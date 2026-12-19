import {
  assignmentPage,
  assignmentSchema,
  type CreateRigInput,
  createRigSchema,
  type Migration,
  migrationSchema,
  rigPage,
} from "@drilling/contracts/rigs"
import { db, type Transaction } from "@drilling/db"
import { type Editor, recordVersion } from "@drilling/db/history"
import {
  type AssignmentRow,
  assignmentHistory,
  destinationRig,
  endAssignment,
  findAssignment,
  findProject,
  findWell,
  insertAssignment,
  insertRig,
  listRigs,
  type RigRow,
  rigInUse,
  setupRecord,
} from "@drilling/db/projects"
import { toCanonical } from "@drilling/units"
import { ApiError } from "../../errors/api-error"
import { finishEdit, verifyEdit } from "../../shared/editing"
import { pagination } from "../../shared/pagination"

export async function createRig(tx: Transaction, editor: Editor, input: CreateRigInput) {
  const parsed = createRigSchema.safeParse(input)
  if (!parsed.success) throw new ApiError("INVALID_INPUT")
  const { name, type, water_depth: depth } = parsed.data
  const rig = await insertRig(tx, editor, {
    name,
    type,
    water_depth: depth?.value ?? null,
    water_depth_unit: depth?.unit ?? null,
    water_depth_ft: depth ? toCanonical("depth", depth.value, depth.unit) : null,
  })
  await recordVersion(tx, editor, { entity: "rig", entity_id: rig.id }, "create", rig.version, rig)
  return rig
}

const readOnly = { isolationLevel: "repeatable read", accessMode: "read only" } as const
type Query = Parameters<typeof pagination>[0]

function rigInfo(row: RigRow) {
  const { id, version, name, type, water_depth, water_depth_unit, water_depth_ft } = row
  return {
    id,
    version,
    name,
    type,
    water_depth: water_depth === null ? null : { value: water_depth, unit: water_depth_unit },
    water_depth_ft,
  }
}
function assignmentInfo({ assignment, rig }: { assignment: AssignmentRow; rig: RigRow }) {
  const { id, version, well_id, effective_from, effective_to, remarks } = assignment
  return assignmentSchema.parse({
    id,
    version,
    well_id,
    effective_from,
    effective_to,
    remarks,
    rig: rigInfo(rig),
  })
}
export function getRigs(editor: Editor, query: Query) {
  return db.transaction(async (tx) => {
    if (!(await findProject(tx, editor))) throw new ApiError("RESOURCE_NOT_FOUND")
    const page = pagination(query)
    const result = await listRigs(tx, editor, page)
    return rigPage.parse({ ...page.info(result.total), data: result.data.map(rigInfo) })
  }, readOnly)
}
export function getAssignments(
  editor: Editor,
  wellId: string,
  query: Query & { operational_date?: string },
) {
  return db.transaction(async (tx) => {
    if (!(await findWell(tx, editor, wellId))) throw new ApiError("RESOURCE_NOT_FOUND")
    const page = pagination(query)
    const { data, total, versions } = await assignmentHistory(tx, editor, wellId, page)
    const latest = await findAssignment(tx, editor, wellId)
    const applicable = query.operational_date
      ? await findAssignment(tx, editor, wellId, query.operational_date)
      : null
    return assignmentPage.parse({
      ...page.info(total),
      operational_date: query.operational_date ?? null,
      applicable: applicable ? assignmentInfo(applicable) : null,
      latest: latest ? assignmentInfo(latest) : null,
      data: data.map((row) => ({
        ...assignmentInfo(row),
        versions: versions
          .filter((v) => v.entity_id === row.assignment.id)
          .map((v) => ({
            version_id: v.id,
            actor_id: v.actor_id,
            recorded_at: v.recorded_at.toISOString(),
            operation: v.operation,
            snapshot: v.snapshot,
          })),
      })),
    })
  }, readOnly)
}

async function recordAssignment(
  tx: Transaction,
  editor: Editor,
  assignment: AssignmentRow,
  rig: RigRow,
) {
  const snapshot = assignmentInfo({ assignment, rig })
  await recordVersion(
    tx,
    editor,
    { entity: "rig_assignment", entity_id: assignment.id },
    assignment.effective_to ? "update" : "create",
    assignment.version,
    snapshot,
  )
  return snapshot
}
export async function startAssignment(
  tx: Transaction,
  editor: Editor,
  wellId: string,
  rig: RigRow,
  start: string,
  remarks?: string,
) {
  const row = await insertAssignment(tx, {
    project_id: editor.project_id,
    well_id: wellId,
    rig_id: rig.id,
    effective_from: start,
    remarks: remarks || null,
  })
  return recordAssignment(tx, editor, row, rig)
}

export function migrateWell(editor: Editor, wellId: string, body: Migration) {
  const parsed = migrationSchema.safeParse(body)
  if (!parsed.success) throw new ApiError("INVALID_INPUT")
  const { expected_assignment: expected, destination, effective_from: start, remarks } = parsed.data
  return db.transaction(async (tx) => {
    // Same lock order and human edit lease as ordinary Well setup.
    const well = await setupRecord(tx, editor, wellId)
    if (!well || !("project_id" in well)) throw new ApiError("RESOURCE_NOT_FOUND")
    const target = { entity: "well", entity_id: well.id } as const
    await verifyEdit(tx, editor, target, body, well.version)
    const prior = await findAssignment(tx, editor, well.id)
    if (prior?.assignment.id !== expected?.id || prior?.assignment.version !== expected?.version)
      throw new ApiError("VERSION_CONFLICT")
    if (prior && start <= prior.assignment.effective_from) throw new ApiError("ASSIGNMENT_DATE")
    let rig: RigRow
    if (destination.kind === "existing") {
      rig = await destinationRig(tx, editor, destination.id)
      if (!rig) throw new ApiError("RESOURCE_NOT_FOUND")
      if (rig.version !== destination.version) throw new ApiError("VERSION_CONFLICT")
      if (await rigInUse(tx, rig.id, start)) throw new ApiError("RIG_UNAVAILABLE")
    } else {
      rig = await createRig(tx, editor, destination.rig)
    }
    if (prior) {
      const ended = await endAssignment(tx, prior.assignment, start)
      if (!ended) throw new ApiError("VERSION_CONFLICT")
      await recordAssignment(tx, editor, ended, prior.rig)
    }
    const saved = await startAssignment(tx, editor, well.id, rig, start, remarks)
    await finishEdit(tx, editor, target, body)
    return saved
  })
}
