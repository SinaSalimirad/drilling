import { leaseResponseSchema } from "@drilling/contracts/editing"
import { errorResponse } from "@drilling/contracts/errors"
import {
  type CreateProject,
  type CreateWell,
  createProjectSchema,
  createWellSchema,
  type Project,
  projectPageSchema,
  projectSchema,
  setupResult,
  type Well,
  wellPageSchema,
  wellSchema,
} from "@drilling/contracts/projects"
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
          input: createWellSchema.parse({ ...draft, designation: draft.designation || null }),
        })
      : await route.patch({
          ...guard,
          entity: "project",
          input: createProjectSchema.parse({ name: draft.name }),
        })
  if (error) throw error.value
  return setupResult.parse(data)
}
