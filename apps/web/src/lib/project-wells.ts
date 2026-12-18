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
