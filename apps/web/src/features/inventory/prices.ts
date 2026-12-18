import { type ProjectProduct, projectProductSchema } from "@drilling/contracts/inventory"
import { api } from "../../lib/api"

import { acquireProductLock, releaseProductLock } from "../products"

export async function startPriceEdit(row: ProjectProduct) {
  return { row, lock_id: await acquireProductLock(row.id) }
}

export type PriceEdit = Awaited<ReturnType<typeof startPriceEdit>>

export function cancelPriceEdit({ row, lock_id }: PriceEdit) {
  return releaseProductLock(row.id, lock_id)
}

export async function updatePrice({ row, lock_id }: PriceEdit, unit_price: string | null) {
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
