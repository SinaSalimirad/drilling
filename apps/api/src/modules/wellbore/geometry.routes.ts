import { editLeaseSchema, leaseResponseSchema } from "@drilling/contracts/editing"
import {
  geometryChange,
  geometryConfirmation,
  geometryHistory,
  geometryImpact,
  geometryParams,
  geometryQuery,
  geometryRecord,
  geometryResult,
} from "@drilling/contracts/geometry"
import { pageQuery, wellboreParams } from "@drilling/contracts/wellbore"
import { z } from "zod"
import { failures, localProjectApi } from "../../shared/local-api"
import {
  applyGeometry,
  cancelGeometryLease,
  geometryLease,
  geometryVersions,
  previewGeometry,
} from "./geometry.service"
import { resolveGeometry } from "./geometry-resolver"

const path = "/wells/:well_id/wellbores/:wellbore_id/geometry"
const item = `${path}/:geometry_id` as const
const lock = { params: geometryParams, response: { 200: leaseResponseSchema, ...failures } }
export function geometryApi() {
  return localProjectApi()
    .get(
      path,
      ({ editor, params, query }) =>
        resolveGeometry(editor, params.well_id, params.wellbore_id, query),
      {
        params: wellboreParams,
        query: geometryQuery,
        response: { 200: geometryResult, ...failures },
      },
    )
    .post(`${path}/preview`, ({ editor, params, body }) => previewGeometry(editor, params, body), {
      params: wellboreParams,
      body: geometryChange,
      response: { 200: geometryImpact, ...failures },
    })
    .post(`${path}/apply`, ({ editor, params, body }) => applyGeometry(editor, params, body), {
      params: wellboreParams,
      body: geometryConfirmation,
      response: { 200: geometryRecord, ...failures },
    })
    .get(
      `${item}/versions`,
      ({ editor, params, query }) => geometryVersions(editor, params, query),
      { params: geometryParams, query: pageQuery, response: { 200: geometryHistory, ...failures } },
    )
    .post(
      `${item}/lock`,
      ({ editor, params, leaseSeconds }) => geometryLease(editor, params, leaseSeconds),
      { ...lock, body: z.strictObject({}) },
    )
    .post(
      `${item}/lock/renew`,
      ({ editor, params, body, leaseSeconds }) =>
        geometryLease(editor, params, leaseSeconds, body.lock_id),
      { ...lock, body: editLeaseSchema },
    )
    .delete(
      `${item}/lock`,
      ({ editor, params, body }) => cancelGeometryLease(editor, params, body.lock_id),
      {
        params: geometryParams,
        body: editLeaseSchema,
        response: { 200: z.strictObject({ released: z.boolean() }), ...failures },
      },
    )
}
