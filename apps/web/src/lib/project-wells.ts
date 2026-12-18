import { inventoryWellsSchema } from "@drilling/contracts/inventory"
import { api } from "./api"

export async function listWells(page: number, signal: AbortSignal) {
  const { data, error } = await api["inventory-wells"].get({
    query: { page: String(page), page_size: "100" },
    fetch: { signal },
  })
  if (error) throw error.value
  return inventoryWellsSchema.parse(data)
}
