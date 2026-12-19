import { leaseResponseSchema } from "@drilling/contracts/editing"
import { errorResponse } from "@drilling/contracts/errors"
import {
  type CreateProject,
  type CreateWell,
  createProjectSchema,
  type Project,
  projectPageSchema,
  projectSchema,
  setupResult,
  type Well,
  wellFields,
  wellPageSchema,
  wellSchema,
} from "@drilling/contracts/projects"
import { assignmentPage, assignmentSchema, type Migration, rigPage } from "@drilling/contracts/rigs"
import { settingsSchema } from "@drilling/contracts/units"
import { api } from "../../lib/api"

export function projectError(error: unknown) {
  const result = errorResponse.safeParse(error)
  return result.success
    ? result.data.message
    : "Could not verify the response. Refresh before trying again."
}

export async function listProjects(page: number, signal: AbortSignal) {
  const { data, error } = await api.projects.get({
    query: { page: String(page) },
    fetch: { signal },
  })
  if (error) throw error.value
  return projectPageSchema.parse(data)
}

export async function listWells(projectId: string, page: number, signal: AbortSignal) {
  const { data, error } = await api
    .projects({ project_id: projectId })
    .wells.get({ query: { page: String(page) }, fetch: { signal } })
  if (error) throw error.value
  return wellPageSchema.parse(data)
}

export async function createProject(input: CreateProject) {
  const { data, error } = await api.projects.post(input)
  if (error) throw error.value
  return projectSchema.parse(data)
}

export async function createWell(projectId: string, input: CreateWell) {
  const { data, error } = await api.projects({ project_id: projectId }).wells.post(input)
  if (error) throw error.value
  return wellSchema.parse(data)
}

function setup(row: Project | Well) {
  const project_id = "project_id" in row ? row.project_id : row.id
  const entity = "project_id" in row ? "well" : "project"
  return api.projects({ project_id }).setup({ entity })({ entity_id: row.id })
}
export async function acquireSetup(row: Project | Well, lock_id?: string) {
  const route = setup(row).lock
  const { data, error } = lock_id ? await route.renew.post({ lock_id }) : await route.post({})
  if (error) throw error.value
  return leaseResponseSchema.parse(data).lock_id
}
export async function releaseSetup(row: Project | Well, lock_id: string) {
  const { error } = await setup(row).lock.delete({ lock_id })
  if (error) throw error.value
}
export async function saveSetup(
  row: Project | Well,
  lock_id: string,
  draft?: { name: string; type: string; designation: string },
) {
  const route = setup(row)
  const guard = { expected_version: row.version, lock_id }
  const { data, error } = !draft
    ? await route.delete(guard)
    : "project_id" in row
      ? await route.patch({
          ...guard,
          entity: "well",
          input: wellFields.parse({ ...draft, designation: draft.designation || null }),
        })
      : await route.patch({
          ...guard,
          entity: "project",
          input: createProjectSchema.parse({ name: draft.name }),
        })
  if (error) throw error.value
  return setupResult.parse(data)
}

export async function setupDepth(
  projectId: string,
  wellId: string | undefined,
  signal: AbortSignal,
) {
  const { data, error } = await api
    .projects({ project_id: projectId })
    ["setup-units"].get({ query: wellId ? { well_id: wellId } : {}, fetch: { signal } })
  if (error) throw error.value
  return settingsSchema.parse(data).effective.depth
}

export async function listRigs(project_id: string, signal: AbortSignal) {
  async function load(page: number) {
    const { data, error } = await api
      .projects({ project_id })
      .rigs.get({ query: { page: String(page), page_size: "100" }, fetch: { signal } })
    if (error) throw error.value
    return rigPage.parse(data)
  }
  const first = await load(1)
  const rigs = [...first.data]
  for (let page = 2; page <= first.total_pages; page++) rigs.push(...(await load(page)).data)
  return rigs
}
function wellRoute(well: Well) {
  return api.projects({ project_id: well.project_id }).wells({ well_id: well.id })
}
export async function assignments(well: Well, page: number, day: string, signal: AbortSignal) {
  const { data, error } = await wellRoute(well)["rig-assignments"].get({
    query: { page: String(page), ...(day ? { operational_date: day } : {}) },
    fetch: { signal },
  })
  if (error) throw error.value
  return assignmentPage.parse(data)
}
export async function migrate(well: Well, body: Migration) {
  const { data, error } = await wellRoute(well).migrate.post(body)
  if (error) throw error.value
  return assignmentSchema.parse(data)
}
