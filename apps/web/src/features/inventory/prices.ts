import { type ProjectProduct, projectProductSchema } from "@drilling/contracts/inventory"
import type { ProjectApi } from "../../lib/api"

import { acquireProductLock, releaseProductLock } from "../products"

export async function startPriceEdit(api: ProjectApi, row: ProjectProduct) {
  return { row, lock_id: await acquireProductLock(api, row.id) }
}

export type PriceEdit = Awaited<ReturnType<typeof startPriceEdit>>

export function cancelPriceEdit(api: ProjectApi, { row, lock_id }: PriceEdit) {
  return releaseProductLock(api, row.id, lock_id)
}

export async function updatePrice(api: ProjectApi, { row, lock_id }: PriceEdit, unit_price: string | null) {
  const { data, error } = await api["project-products"]({ project_product_id: row.id }).price.patch(
    {
      lock_id,
      expected_version: row.version,
      unit_price,
    },
  )
  if (error) throw error.value
  return projectProductSchema.parse(data)
}
