import { errorResponse } from "@drilling/contracts/errors"
import {
  acknowledgeSchema,
  type CreateInventory,
  createInventorySchema,
  type InventoryRow,
  inventoryPageSchema,
  inventoryRowSchema,
  inventorySectionsSchema,
  inventoryWellsSchema,
  leaseResponseSchema,
  type Movements,
} from "@drilling/contracts/inventory"
import { api } from "../../lib/api"

export function inventoryError(error: unknown) {
  const result = errorResponse.safeParse(error)
  return result.success
    ? result.data.message
    : "Could not verify the inventory response. Refresh before trying again."
}

export async function listWells(page: number, signal: AbortSignal) {
  const { data, error } = await api["inventory-wells"].get({
    query: { page: String(page), page_size: "100" },
    fetch: { signal },
  })
  if (error) throw error.value
  return inventoryWellsSchema.parse(data)
}

export async function listInventory(
  wellId: string,
  day: string,
  page: number,
  pageSize: number,
  signal: AbortSignal,
  productId?: string,
) {
  const { data, error } = await api.wells({ well_id: wellId }).inventory.get({
    query: {
      ...(productId ? { project_product_id: productId } : {}),
      operational_date: day,
      page: String(page),
      page_size: String(pageSize),
    },
    fetch: { signal },
  })
  if (error) throw error.value
  return inventoryPageSchema.parse(data)
}

const lock = (id: string) => api({ entity: "inventory" })({ id }).lock

export async function beginEdit(row: InventoryRow) {
  const { data, error } = await lock(row.id).post({})
  if (error) throw error.value
  const lease = leaseResponseSchema.parse(data)
  return { row, guard: { lock_id: lease.lock_id, expected_version: row.version } }
}

export type InventoryEdit = Awaited<ReturnType<typeof beginEdit>>

export async function cancelEdit({ row, guard }: InventoryEdit) {
  const { error } = await lock(row.id).delete({ lock_id: guard.lock_id })
  if (error) throw error.value
}

export async function saveEdit(edit: InventoryEdit, changes: Movements | null) {
  const endpoint = api.inventory({ inventory_id: edit.row.id })
  if (changes === null) {
    const { data, error } = await endpoint.delete(edit.guard)
    if (error) throw error.value
    return acknowledgeSchema.parse(data)
  }
  const { data, error } = await endpoint.patch({ ...edit.guard, changes })
  if (error) throw error.value
  return inventoryRowSchema.parse(data)
}

export async function createEntry(wellId: string, input: CreateInventory) {
  const { data, error } = await api
    .wells({ well_id: wellId })
    .inventory.post(createInventorySchema.parse(input))
  if (error) throw error.value
  return inventoryRowSchema.parse(data)
}

export async function listSections(wellId: string, page: number, signal: AbortSignal) {
  const { data, error } = await api.wells({ well_id: wellId }).sections.get({
    query: { page: String(page), page_size: "100" },
    fetch: { signal },
  })
  if (error) throw error.value
  return inventorySectionsSchema.parse(data)
}
