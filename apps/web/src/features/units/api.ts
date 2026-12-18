import { leaseResponseSchema } from "@drilling/contracts/editing"
import { errorResponse } from "@drilling/contracts/errors"
import {
  type Settings,
  settingsHistory,
  settingsSchema,
  type UnitParams,
} from "@drilling/contracts/units"
import type { Preferences } from "@drilling/units"
import { api } from "../../lib/api"

const endpoint = ({ scope, owner_id }: UnitParams) => api["unit-settings"]({ scope })({ owner_id })
export function message(error: unknown) {
  const parsed = errorResponse.safeParse(error)
  return parsed.success
    ? parsed.data.message
    : "Could not verify unit settings. Refresh before trying again."
}
export async function getSettings(target: UnitParams, signal: AbortSignal) {
  const { data, error } = await endpoint(target).get({ query: {}, fetch: { signal } })
  if (error) throw error.value
  return settingsSchema.parse(data)
}
export async function getHistory(target: UnitParams, page: number, signal: AbortSignal) {
  const { data, error } = await endpoint(target).versions.get({
    query: { page: String(page) },
    fetch: { signal },
  })
  if (error) throw error.value
  return settingsHistory.parse(data)
}
export async function edit(target: UnitParams, lock_id?: string) {
  const route = endpoint(target).lock
  const { data, error } = lock_id ? await route.renew.post({ lock_id }) : await route.post({})
  if (error) throw error.value
  return leaseResponseSchema.parse(data).lock_id
}
export async function release(target: UnitParams, lock_id: string) {
  const { error } = await endpoint(target).lock.delete({ lock_id })
  if (error) throw error.value
}
export async function save(state: Settings, lock_id: string, change: Preferences | string) {
  const guard = { lock_id, expected_versions: state.versions }
  const route = endpoint(state)
  const { data, error } =
    typeof change === "string"
      ? await route.restore.post({ ...guard, version_id: change })
      : await route.patch({ ...guard, preferences: change })
  if (error) throw error.value
  return settingsSchema.parse(data)
}
