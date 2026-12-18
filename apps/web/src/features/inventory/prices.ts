import { type ProjectProduct, projectProductSchema } from "@drilling/contracts/inventory"
import { api } from "../../lib/api"

const lock = (id: string) => api({ entity: "project-products" })({ id }).lock

export async function startPriceEdit(row: ProjectProduct) {
  const { data, error } = await lock(row.id).post({})
  if (error) throw error.value
  return { row, lock_id: data.lock_id }
}

export type PriceEdit = Awaited<ReturnType<typeof startPriceEdit>>

export async function cancelPriceEdit({ row, lock_id }: PriceEdit) {
  const { error } = await lock(row.id).delete({ lock_id })
  if (error) throw error.value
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
