import { leaseResponseSchema } from "@drilling/contracts/editing"
import { errorResponse } from "@drilling/contracts/errors"
import {
  type CreateWellbore,
  createWellboreSchema,
  renameSchema,
  restoreSchema,
  type Wellbore,
  wellboreHistorySchema,
  wellborePageSchema,
  wellboreSchema,
} from "@drilling/contracts/wellbore"
import type { ProjectApi } from "../../lib/api"

export { catalog } from "../../lib/project-wells"

export function message(error: unknown) {
  const result = errorResponse.safeParse(error)
  return result.success
    ? (result.data.issues?.[0]?.message ?? result.data.message)
    : "Could not verify the server response. Refresh before trying again."
}
const collection = (api: ProjectApi, well_id: string) => api.wells({ well_id }).wellbores
const item = (api: ProjectApi, row: Wellbore) => collection(api, row.well_id)({ wellbore_id: row.id })

export async function hierarchy(api: ProjectApi, wellId: string, signal: AbortSignal, recordedAsOf?: string) {
  const rows: Wellbore[] = []
  for (let page = 1; ; page++) {
    const { data, error } = await collection(api, wellId).get({
      query: {
        page: String(page),
        page_size: "100",
        ...(recordedAsOf ? { recorded_as_of: recordedAsOf } : {}),
      },
      fetch: { signal },
    })
    if (error) throw error.value
    const result = wellborePageSchema.parse(data)
    rows.push(...result.data)
    if (page >= result.total_pages) return rows
  }
}
export async function create(api: ProjectApi, wellId: string, input: CreateWellbore) {
  const { data, error } = await collection(api, wellId).post(createWellboreSchema.parse(input))
  if (error) throw error.value
  return wellboreSchema.parse(data)
}
export async function history(api: ProjectApi, row: Wellbore, page: number, signal: AbortSignal) {
  const { data, error } = await item(api, row).versions.get({
    query: { page: String(page) },
    fetch: { signal },
  })
  if (error) throw error.value
  return wellboreHistorySchema.parse(data)
}
export async function currentVersion(api: ProjectApi, row: Wellbore) {
  const { data, error } = await item(api, row).get({ query: {} })
  if (error) throw error.value
  return wellboreSchema.parse(data).version
}
export async function acquire(api: ProjectApi, row: Wellbore) {
  const { data, error } = await item(api, row).lock.post({})
  if (error) throw error.value
  return leaseResponseSchema.parse(data)
}
export async function renew(api: ProjectApi, row: Wellbore, lock_id: string) {
  const { data, error } = await item(api, row).lock.renew.post({ lock_id })
  if (error) throw error.value
  return leaseResponseSchema.parse(data)
}
export async function release(api: ProjectApi, row: Wellbore, lock_id: string) {
  const { error } = await item(api, row).lock.delete({ lock_id })
  if (error) throw error.value
}
export async function rename(api: ProjectApi, row: Wellbore, lock_id: string, name: string) {
  const body = renameSchema.parse({ name, lock_id, expected_version: row.version })
  const { data, error } = await item(api, row).patch(body)
  if (error) throw error.value
  return wellboreSchema.parse(data)
}
export async function restore(api: ProjectApi, row: Wellbore, version_id: string) {
  const { lock_id } = await acquire(api, row)
  try {
    const body = restoreSchema.parse({ version_id, expected_version: row.version, lock_id })
    const { data, error } = await item(api, row).restore.post(body)
    if (error) throw error.value
    return wellboreSchema.parse(data)
  } catch (error) {
    await release(api, row, lock_id).catch(() =>
      console.warn("Wellbore lease release could not be verified"),
    )
    throw error
  }
}
