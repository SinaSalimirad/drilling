export { geometryApi } from "./geometry.routes"
export { resolveGeometry } from "./geometry-resolver"

import { editLeaseSchema, leaseResponseSchema } from "@drilling/contracts/editing"
import {
  createWellboreSchema,
  pageQuery,
  renameSchema,
  restoreSchema,
  wellboreHistorySchema,
  wellborePageSchema,
  wellboreParams,
  wellboreQuery,
  wellboreSchema,
  wellParams,
} from "@drilling/contracts/wellbore"
import { z } from "zod"
import { failures, localProjectApi } from "../../shared/local-api"
import {
  cancelLease,
  changeName,
  createWellbore,
  editLease,
  getWellbore,
  hierarchy,
  wellboreHistory,
} from "./wellbore.service"

const collection = "/wells/:well_id/wellbores"
const item = `${collection}/:wellbore_id` as const
const read = { params: wellboreParams, response: { 200: wellboreSchema, ...failures } }
const lock = { params: wellboreParams, response: { 200: leaseResponseSchema, ...failures } }

export function wellboreApi() {
  return localProjectApi()
    .get(collection, ({ editor, params, query }) => hierarchy(editor, params.well_id, query), {
      params: wellParams,
      query: wellboreQuery,
      response: { 200: wellborePageSchema, ...failures },
    })
    .post(
      collection,
      async ({ editor, params, body, status }) =>
        status(201, await createWellbore(editor, params.well_id, body)),
      {
        params: wellParams,
        body: createWellboreSchema,
        response: { 201: wellboreSchema, ...failures },
      },
    )
    .get(item, ({ editor, params }) => getWellbore(editor, params.well_id, params.wellbore_id), {
      ...read,
      query: z.strictObject({}),
    })
    .patch(
      item,
      ({ editor, params, body }) => changeName(editor, params.well_id, params.wellbore_id, body),
      { ...read, body: renameSchema },
    )
    .get(
      `${item}/versions`,
      ({ editor, params, query }) =>
        wellboreHistory(editor, params.well_id, params.wellbore_id, query),
      {
        params: wellboreParams,
        query: pageQuery,
        response: { 200: wellboreHistorySchema, ...failures },
      },
    )
    .post(
      `${item}/restore`,
      ({ editor, params, body }) => changeName(editor, params.well_id, params.wellbore_id, body),
      { ...read, body: restoreSchema },
    )
    .post(
      `${item}/lock`,
      ({ editor, params, leaseSeconds }) =>
        editLease(editor, params.well_id, params.wellbore_id, { action: "acquire" }, leaseSeconds),
      { ...lock, body: z.strictObject({}) },
    )
    .post(
      `${item}/lock/renew`,
      ({ editor, params, body, leaseSeconds }) =>
        editLease(
          editor,
          params.well_id,
          params.wellbore_id,
          { action: "renew", lock_id: body.lock_id },
          leaseSeconds,
        ),
      { ...lock, body: editLeaseSchema },
    )
    .delete(
      `${item}/lock`,
      ({ editor, params, body }) =>
        cancelLease(editor, params.well_id, params.wellbore_id, body.lock_id),
      {
        params: wellboreParams,
        body: editLeaseSchema,
        response: { 200: z.strictObject({ released: z.boolean() }), ...failures },
      },
    )
}
export { changeName, createWellbore }
