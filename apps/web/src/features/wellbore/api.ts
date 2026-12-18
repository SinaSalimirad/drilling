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
import { api } from "../../lib/api"
import { listWells } from "../../lib/project-wells"

export function message(error: unknown) {
  const result = errorResponse.safeParse(error)
  return result.success
    ? (result.data.issues?.[0]?.message ?? result.data.message)
    : "Could not verify the server response. Refresh before trying again."
}
export async function catalog(signal: AbortSignal) {
  const first = await listWells(1, signal)
  const wells = [...first.data]
  for (let page = 2; page <= first.total_pages; page++) {
    const next = await listWells(page, signal)
    if (next.project.id !== first.project.id) throw new Error("Project changed")
    wells.push(...next.data)
  }
  return { project: first.project, wells }
}
const collection = (well_id: string) => api.wells({ well_id }).wellbores
const item = (row: Wellbore) => collection(row.well_id)({ wellbore_id: row.id })

export async function hierarchy(wellId: string, signal: AbortSignal, recordedAsOf?: string) {
  const rows: Wellbore[] = []
  for (let page = 1; ; page++) {
    const { data, error } = await collection(wellId).get({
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
export async function create(wellId: string, input: CreateWellbore) {
  const { data, error } = await collection(wellId).post(createWellboreSchema.parse(input))
  if (error) throw error.value
  return wellboreSchema.parse(data)
}
export async function history(row: Wellbore, page: number, signal: AbortSignal) {
  const { data, error } = await item(row).versions.get({
    query: { page: String(page) },
    fetch: { signal },
  })
  if (error) throw error.value
  return wellboreHistorySchema.parse(data)
}
export async function currentVersion(row: Wellbore) {
  const { data, error } = await item(row).get({ query: {} })
  if (error) throw error.value
  return wellboreSchema.parse(data).version
}
export async function acquire(row: Wellbore) {
  const { data, error } = await item(row).lock.post({})
  if (error) throw error.value
  return leaseResponseSchema.parse(data)
}
export async function renew(row: Wellbore, lock_id: string) {
  const { data, error } = await item(row).lock.renew.post({ lock_id })
  if (error) throw error.value
  return leaseResponseSchema.parse(data)
}
export async function release(row: Wellbore, lock_id: string) {
  const { error } = await item(row).lock.delete({ lock_id })
  if (error) throw error.value
}
export async function rename(row: Wellbore, lock_id: string, name: string) {
  const body = renameSchema.parse({ name, lock_id, expected_version: row.version })
  const { data, error } = await item(row).patch(body)
  if (error) throw error.value
  return wellboreSchema.parse(data)
}
export async function restore(row: Wellbore, version_id: string) {
  const { lock_id } = await acquire(row)
  try {
    const body = restoreSchema.parse({ version_id, expected_version: row.version, lock_id })
    const { data, error } = await item(row).restore.post(body)
    if (error) throw error.value
    return wellboreSchema.parse(data)
  } catch (error) {
    await release(row, lock_id).catch(() =>
      console.warn("Wellbore lease release could not be verified"),
    )
    throw error
  }
}
