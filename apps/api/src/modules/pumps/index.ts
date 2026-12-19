import { editLeaseSchema, leaseResponseSchema } from "@drilling/contracts/editing"
import {
  changeSchema,
  confirmationSchema,
  impactSchema,
  itemParams,
  pageQuery,
  pumpHistory,
  snapshotSchema,
  summaryQuery,
  summarySchema,
  wellParams,
} from "@drilling/contracts/pumps"
import { z } from "zod"
import { failures, localProjectApi } from "../../shared/local-api"
import { apply, cancel, lease, preview, versions } from "./pumps.service"
import { pumpSummary } from "./summary"

const path = "/wells/:well_id/pumps"
const item = `${path}/:entity/:entity_id` as const
const lock = { params: itemParams, response: { 200: leaseResponseSchema, ...failures } }

export function pumpsApi() {
  return localProjectApi()
    .get(path, ({ editor, params, query }) => pumpSummary(editor, params.well_id, query), {
      params: wellParams,
      query: summaryQuery,
      response: { 200: summarySchema, ...failures },
    })
    .post(`${path}/preview`, ({ editor, params, body }) => preview(editor, params.well_id, body), {
      params: wellParams,
      body: changeSchema,
      response: { 200: impactSchema, ...failures },
    })
    .post(
      `${path}/apply`,
      ({ editor, params, body, leaseSeconds }) => apply(editor, params.well_id, body, leaseSeconds),
      {
        params: wellParams,
        body: confirmationSchema,
        response: { 200: snapshotSchema, ...failures },
      },
    )
    .get(
      `${item}/versions`,
      ({ editor, params, query }) => versions(editor, params.well_id, params, query),
      { params: itemParams, query: pageQuery, response: { 200: pumpHistory, ...failures } },
    )
    .post(
      `${item}/lock`,
      ({ editor, params, leaseSeconds }) => lease(editor, params.well_id, params, leaseSeconds),
      { ...lock, body: z.strictObject({}) },
    )
    .post(
      `${item}/lock/renew`,
      ({ editor, params, body, leaseSeconds }) =>
        lease(editor, params.well_id, params, leaseSeconds, body.lock_id),
      { ...lock, body: editLeaseSchema },
    )
    .delete(
      `${item}/lock`,
      ({ editor, params, body }) => cancel(editor, params.well_id, params, body.lock_id),
      {
        params: itemParams,
        body: editLeaseSchema,
        response: { 200: z.strictObject({ released: z.boolean() }), ...failures },
      },
    )
}
export { pumpSummary }
