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
import {
  assignmentPage,
  assignmentParams,
  assignmentQuery,
  assignmentSchema,
  migrationSchema,
  rigPage,
} from "@drilling/contracts/rigs"
import { settingsSchema } from "@drilling/contracts/units"
import { z } from "zod"
import { failures, localApi } from "../../shared/local-api"
import { readSettings } from "../units"
import { createProject, createWell, getProjects, getWells } from "./projects.service"
import { getAssignments, getRigs, migrateWell } from "./rigs.service"
import { cancelSetup, changeSetup, setupLease } from "./setup.service"

const item = "/projects/:project_id/setup/:entity/:entity_id"
const lease = { params: setupParams, response: { 200: leaseResponseSchema, ...failures } }
const change = { params: setupParams, response: { 200: setupResult, ...failures } }
export function projectsApi() {
  return localApi()
    .get(
      "/projects/:project_id/rigs",
      ({ operator, params, query }) =>
        getRigs({ ...operator, project_id: params.project_id }, query),
      { params: projectParams, query: pageQuery, response: { 200: rigPage, ...failures } },
    )
    .get(
      "/projects/:project_id/wells/:well_id/rig-assignments",
      ({ operator, params, query }) =>
        getAssignments({ ...operator, project_id: params.project_id }, params.well_id, query),
      {
        params: assignmentParams,
        query: assignmentQuery,
        response: { 200: assignmentPage, ...failures },
      },
    )
    .post(
      "/projects/:project_id/wells/:well_id/migrate",
      ({ operator, params, body }) =>
        migrateWell({ ...operator, project_id: params.project_id }, params.well_id, body),
      {
        params: assignmentParams,
        body: migrationSchema,
        response: { 200: assignmentSchema, ...failures },
      },
    )
    .get(
      "/projects/:project_id/setup-units",
      ({ operator, params, query }) =>
        readSettings(
          { ...operator, project_id: params.project_id },
          query.well_id
            ? { scope: "well", owner_id: query.well_id }
            : { scope: "project", owner_id: params.project_id.toLowerCase() },
        ),
      {
        params: projectParams,
        query: z.strictObject({ well_id: z.uuid().optional() }),
        response: { 200: settingsSchema, ...failures },
      },
    )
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
