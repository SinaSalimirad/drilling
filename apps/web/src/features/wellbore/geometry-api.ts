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
import type { ProjectApi } from "../../lib/api"

const endpoint = (api: ProjectApi, well_id: string, wellbore_id: string) =>
  api.wells({ well_id }).wellbores({ wellbore_id }).geometry
const item = (api: ProjectApi, r: GeometryRecord) => endpoint(api, r.well_id, r.wellbore_id)({ geometry_id: r.id })

export async function loadGeometry(api: ProjectApi, 
  well: string,
  bore: string,
  signal: AbortSignal,
  recorded_as_of?: string,
) {
  const { data, error } = await endpoint(api, well, bore).get({
    query: recorded_as_of ? { recorded_as_of } : {},
    fetch: { signal },
  })
  if (error) throw error.value
  return geometryResult.parse(data)
}
export async function versions(api: ProjectApi, r: GeometryRecord, page: number, signal: AbortSignal) {
  const { data, error } = await item(api, r).versions.get({
    query: { page: String(page) },
    fetch: { signal },
  })
  if (error) throw error.value
  return geometryHistory.parse(data)
}
export async function lease(api: ProjectApi, r: GeometryRecord, lock_id?: string) {
  const route = item(api, r).lock
  const { data, error } = lock_id ? await route.renew.post({ lock_id }) : await route.post({})
  if (error) throw error.value
  return leaseResponseSchema.parse(data).lock_id
}
export async function releaseGeometry(api: ProjectApi, r: GeometryRecord, lock_id: string) {
  const { error } = await item(api, r).lock.delete({ lock_id })
  if (error) throw error.value
}
export async function preview(api: ProjectApi, well: string, bore: string, change: GeometryChange) {
  const { data, error } = await endpoint(api, well, bore).preview.post(change)
  if (error) throw error.value
  return geometryImpact.parse(data)
}
export async function apply(api: ProjectApi, well: string, bore: string, confirmation: GeometryConfirmation) {
  const { data, error } = await endpoint(api, well, bore).apply.post(confirmation)
  if (error) throw error.value
  return geometryRecord.parse(data)
}
