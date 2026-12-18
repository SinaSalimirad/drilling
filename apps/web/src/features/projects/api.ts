import { errorResponse } from "@drilling/contracts/errors"
import {
  type CreateProject,
  type CreateWell,
  projectPageSchema,
  projectSchema,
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
