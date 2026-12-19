import { leaseResponseSchema } from "@drilling/contracts/editing"
import {
  type GeometryChange,
  type GeometryConfirmation,
  type GeometryRecord,
  geometryHistory,
  geometryImpact,
  geometryRecord,
  geometryResult,
} from "@drilling/contracts/geometry"
import { api } from "../../lib/api"

const endpoint = (well_id: string, wellbore_id: string) =>
  api.wells({ well_id }).wellbores({ wellbore_id }).geometry
const item = (r: GeometryRecord) => endpoint(r.well_id, r.wellbore_id)({ geometry_id: r.id })

export async function loadGeometry(
  well: string,
  bore: string,
  signal: AbortSignal,
  recorded_as_of?: string,
) {
  const { data, error } = await endpoint(well, bore).get({
    query: recorded_as_of ? { recorded_as_of } : {},
    fetch: { signal },
  })
  if (error) throw error.value
  return geometryResult.parse(data)
}
export async function versions(r: GeometryRecord, page: number, signal: AbortSignal) {
  const { data, error } = await item(r).versions.get({
    query: { page: String(page) },
    fetch: { signal },
  })
  if (error) throw error.value
  return geometryHistory.parse(data)
}
export async function lease(r: GeometryRecord, lock_id?: string) {
  const route = item(r).lock
  const { data, error } = lock_id ? await route.renew.post({ lock_id }) : await route.post({})
  if (error) throw error.value
  return leaseResponseSchema.parse(data).lock_id
}
export async function releaseGeometry(r: GeometryRecord, lock_id: string) {
  const { error } = await item(r).lock.delete({ lock_id })
  if (error) throw error.value
}
export async function preview(well: string, bore: string, change: GeometryChange) {
  const { data, error } = await endpoint(well, bore).preview.post(change)
  if (error) throw error.value
  return geometryImpact.parse(data)
}
export async function apply(well: string, bore: string, confirmation: GeometryConfirmation) {
  const { data, error } = await endpoint(well, bore).apply.post(confirmation)
  if (error) throw error.value
  return geometryRecord.parse(data)
}
