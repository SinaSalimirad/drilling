import { editLeaseSchema, leaseResponseSchema } from "@drilling/contracts/editing"
import {
  pageQuery,
  restoreSettingsSchema,
  saveSettingsSchema,
  settingsHistory,
  settingsSchema,
  unitParams,
} from "@drilling/contracts/units"
import { z } from "zod"
import { failures, localProjectApi } from "../../shared/local-api"
import { lease, readSettings, release, saveSettings, versions } from "./units.service"

const path = "/unit-settings/:scope/:owner_id"
const read = { params: unitParams, response: { 200: settingsSchema, ...failures } }
const lock = { params: unitParams, response: { 200: leaseResponseSchema, ...failures } }
export function unitsApi() {
  return localProjectApi()
    .get(path, ({ editor, params }) => readSettings(editor, params), {
      ...read,
      query: z.strictObject({}),
    })
    .patch(path, ({ editor, params, body }) => saveSettings(editor, params, body), {
      ...read,
      body: saveSettingsSchema,
    })
    .post(`${path}/restore`, ({ editor, params, body }) => saveSettings(editor, params, body), {
      ...read,
      body: restoreSettingsSchema,
    })
    .get(`${path}/versions`, ({ editor, params, query }) => versions(editor, params, query), {
      params: unitParams,
      query: pageQuery,
      response: { 200: settingsHistory, ...failures },
    })
    .post(
      `${path}/lock`,
      ({ editor, params, leaseSeconds }) => lease(editor, params, leaseSeconds),
      { ...lock, body: z.strictObject({}) },
    )
    .post(
      `${path}/lock/renew`,
      ({ editor, params, leaseSeconds, body }) => lease(editor, params, leaseSeconds, body.lock_id),
      { ...lock, body: editLeaseSchema },
    )
    .delete(`${path}/lock`, ({ editor, params, body }) => release(editor, params, body.lock_id), {
      params: unitParams,
      body: editLeaseSchema,
      response: { 200: z.strictObject({ released: z.boolean() }), ...failures },
    })
}
export { readSettings }
