import { leaseResponseSchema } from "@drilling/contracts/editing"
import { errorResponse } from "@drilling/contracts/errors"
import {
  type Settings,
  settingsHistory,
  settingsSchema,
  type UnitParams,
} from "@drilling/contracts/units"
import type { Preferences } from "@drilling/units"
import type { ProjectApi } from "../../lib/api"

const endpoint = (api: ProjectApi, { scope, owner_id }: UnitParams) => api["unit-settings"]({ scope })({ owner_id })
export function message(error: unknown) {
  const parsed = errorResponse.safeParse(error)
  return parsed.success
    ? parsed.data.message
    : "Could not verify unit settings. Refresh before trying again."
}
export async function getSettings(api: ProjectApi, target: UnitParams, signal: AbortSignal) {
  const { data, error } = await endpoint(api, target).get({ query: {}, fetch: { signal } })
  if (error) throw error.value
  return settingsSchema.parse(data)
}
export async function getHistory(api: ProjectApi, target: UnitParams, page: number, signal: AbortSignal) {
  const { data, error } = await endpoint(api, target).versions.get({
    query: { page: String(page) },
    fetch: { signal },
  })
  if (error) throw error.value
  return settingsHistory.parse(data)
}
export async function edit(api: ProjectApi, target: UnitParams, lock_id?: string) {
  const route = endpoint(api, target).lock
  const { data, error } = lock_id ? await route.renew.post({ lock_id }) : await route.post({})
  if (error) throw error.value
  return leaseResponseSchema.parse(data).lock_id
}
export async function release(api: ProjectApi, target: UnitParams, lock_id: string) {
  const { error } = await endpoint(api, target).lock.delete({ lock_id })
  if (error) throw error.value
}
export async function save(api: ProjectApi, state: Settings, lock_id: string, change: Preferences | string) {
  const guard = { lock_id, expected_versions: state.versions }
  const route = endpoint(api, state)
  const { data, error } =
    typeof change === "string"
      ? await route.restore.post({ ...guard, version_id: change })
      : await route.patch({ ...guard, preferences: change })
  if (error) throw error.value
  return settingsSchema.parse(data)
}
