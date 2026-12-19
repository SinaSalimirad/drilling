import { inventoryWellsSchema } from "@drilling/contracts/inventory"
import type { ProjectApi } from "./api"

export async function listWells(api: ProjectApi, page: number, signal: AbortSignal) {
  const { data, error } = await api["inventory-wells"].get({
    query: { page: String(page), page_size: "100" },
    fetch: { signal },
  })
  if (error) throw error.value
  return inventoryWellsSchema.parse(data)
}

export async function catalog(api: ProjectApi, signal: AbortSignal) {
  const first = await listWells(api, 1, signal)
  const wells = [...first.data]
  for (let page = 2; page <= first.total_pages; page++) {
    const next = await listWells(api, page, signal)
    if (next.project.id !== first.project.id) throw new Error("Project changed")
    wells.push(...next.data)
  }
  return { project: first.project, wells }
}
