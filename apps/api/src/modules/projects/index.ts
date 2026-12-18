import {
  createProjectSchema,
  createWellSchema,
  pageQuery,
  projectPageSchema,
  projectParams,
  projectSchema,
  wellPageSchema,
  wellSchema,
} from "@drilling/contracts/projects"
import { failures, localApi } from "../../shared/local-api"
import { createProject, createWell, getProjects, getWells } from "./projects.service"

export function projectsApi() {
  return localApi()
    .get("/projects", ({ operator, query }) => getProjects(operator, query), {
      query: pageQuery,
      response: { 200: projectPageSchema, ...failures },
    })
    .post(
      "/projects",
      async ({ operator, body, status }) => status(201, await createProject(operator, body)),
      { body: createProjectSchema, response: { 201: projectSchema, ...failures } },
    )
    .get(
      "/projects/:project_id/wells",
      ({ operator, params, query }) =>
        getWells({ ...operator, project_id: params.project_id }, query),
      { params: projectParams, query: pageQuery, response: { 200: wellPageSchema, ...failures } },
    )
    .post(
      "/projects/:project_id/wells",
      async ({ operator, params, body, status }) =>
        status(201, await createWell({ ...operator, project_id: params.project_id }, body)),
      { params: projectParams, body: createWellSchema, response: { 201: wellSchema, ...failures } },
    )
}
