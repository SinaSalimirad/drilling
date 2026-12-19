import { leaseResponseSchema } from "@drilling/contracts/editing"
import { errorResponse } from "@drilling/contracts/errors"
import {
  type Change,
  type Confirmation,
  impactSchema,
  pumpHistory,
  type Snapshot,
  snapshotSchema,
  summarySchema,
} from "@drilling/contracts/pumps"
import { api } from "../../lib/api"

const endpoint = (well_id: string) => api.wells({ well_id }).pumps
const item = (row: Snapshot) => endpoint(row.well_id)({ entity: row.entity })({ entity_id: row.id })
export function message(error: unknown) {
  const result = errorResponse.safeParse(error)
  return result.success
    ? result.data.message
    : "Unable to verify the response. Refresh before retrying."
}
export async function summary(wellId: string, operational_date: string, signal: AbortSignal) {
  const { data, error } = await endpoint(wellId).get({
    query: { operational_date },
    fetch: { signal },
  })
  if (error) throw error.value
  return summarySchema.parse(data)
}
export async function versions(row: Snapshot, page: number, signal: AbortSignal) {
  const { data, error } = await item(row).versions.get({
    query: { page: String(page) },
    fetch: { signal },
  })
  if (error) throw error.value
  return pumpHistory.parse(data)
}
export async function acquire(row: Snapshot, lock_id?: string) {
  const route = item(row).lock
  const { data, error } = lock_id ? await route.renew.post({ lock_id }) : await route.post({})
  if (error) throw error.value
  return leaseResponseSchema.parse(data).lock_id
}
export async function release(row: Snapshot, lock_id: string) {
  const { error } = await item(row).lock.delete({ lock_id })
  if (error) throw error.value
}
export async function preview(wellId: string, change: Change) {
  const { data, error } = await endpoint(wellId).preview.post(change)
  if (error) throw error.value
  return impactSchema.parse(data)
}
export async function apply(wellId: string, confirmation: Confirmation) {
  const { data, error } = await endpoint(wellId).apply.post(confirmation)
  if (error) throw error.value
  return snapshotSchema.parse(data)
}
