import { editLeaseSchema, leaseResponseSchema, writeGuardSchema } from "@drilling/contracts/editing"
import {
  createProjectSchema,
  createWellSchema,
  pageQuery,
  projectPageSchema,
  projectParams,
  projectSchema,
  setupEdit,
  setupParams,
  setupResult,
  wellPageSchema,
  wellSchema,
} from "@drilling/contracts/projects"
import { z } from "zod"
import { failures, localApi } from "../../shared/local-api"
import { createProject, createWell, getProjects, getWells } from "./projects.service"
import { cancelSetup, changeSetup, setupLease } from "./setup.service"

const item = "/projects/:project_id/setup/:entity/:entity_id"
const lease = { params: setupParams, response: { 200: leaseResponseSchema, ...failures } }
const change = { params: setupParams, response: { 200: setupResult, ...failures } }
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

    .post(`${item}/lock`, ({ operator, params }) => setupLease(operator, params), {
      ...lease,
      body: z.strictObject({}),
    })
    .post(
      `${item}/lock/renew`,
      ({ operator, params, body }) => setupLease(operator, params, body.lock_id),
      { ...lease, body: editLeaseSchema },
    )
    .delete(
      `${item}/lock`,
      ({ operator, params, body }) => cancelSetup(operator, params, body.lock_id),
      {
        params: setupParams,
        body: editLeaseSchema,
        response: { 200: z.strictObject({ released: z.boolean() }), ...failures },
      },
    )
    .patch(item, ({ operator, params, body }) => changeSetup(operator, params, body), {
      ...change,
      body: setupEdit,
    })
    .delete(item, ({ operator, params, body }) => changeSetup(operator, params, body), {
      ...change,
      body: writeGuardSchema,
    })
}
