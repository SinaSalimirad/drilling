import {
  type CreateProject,
  type CreateWell,
  createWellSchema,
  projectPageSchema,
  projectSchema,
  wellPageSchema,
  wellSchema,
} from "@drilling/contracts/projects"
import { db, type Transaction } from "@drilling/db"
import { type Editor, recordVersion } from "@drilling/db/history"
import {
  findProject,
  insertProject,
  insertWell,
  listProjects,
  listWells,
} from "@drilling/db/projects"
import { ApiError } from "../../errors/api-error"
import { pagination } from "../../shared/pagination"
import { createRig, startAssignment } from "./rigs.service"

type Operator = Omit<Editor, "project_id">
type Query = Parameters<typeof pagination>[0]

export function getProjects(operator: Operator, query: Query) {
  const page = pagination(query)
  return db.transaction(
    async (tx) => {
      const { data, total } = await listProjects(tx, operator.organization_id, page)
      return projectPageSchema.parse({ ...page.info(total), data })
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  )
}

export function createProject(operator: Operator, input: CreateProject) {
  return db.transaction(async (tx) => {
    const project = await insertProject(tx, operator.organization_id, input.name)
    await recordVersion(
      tx,
      { ...operator, project_id: project.id },
      { entity: "project", entity_id: project.id },
      "create",
      1,
      project,
    )
    return projectSchema.parse({ id: project.id, name: project.name, version: project.version })
  })
}

async function checkProject(tx: Transaction, editor: Editor, lock = false) {
  if (!(await findProject(tx, editor, lock))) throw new ApiError("RESOURCE_NOT_FOUND")
}

export function getWells(editor: Editor, query: Query) {
  const page = pagination(query)
  return db.transaction(
    async (tx) => {
      await checkProject(tx, editor)
      const { data, total } = await listWells(tx, editor, page)
      return wellPageSchema.parse({ ...page.info(total), data })
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  )
}

export function createWell(editor: Editor, input: CreateWell) {
  const parsed = createWellSchema.safeParse(input)
  if (!parsed.success) throw new ApiError("INVALID_INPUT")
  return db.transaction(async (tx) => {
    await checkProject(tx, editor, true)
    const well = await insertWell(tx, editor, parsed.data)
    await recordVersion(tx, editor, { entity: "well", entity_id: well.id }, "create", 1, well)
    if (parsed.data.rig && parsed.data.effective_from) {
      const rig = await createRig(tx, editor, parsed.data.rig)
      await startAssignment(tx, editor, well.id, rig, parsed.data.effective_from)
    }
    const { id, project_id, name, type, designation } = well
    return wellSchema.parse({ id, project_id, name, type, designation, version: well.version })
  })
}
