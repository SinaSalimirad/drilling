import { errorResponse } from "@drilling/contracts/errors"
import {
  type CreateProjectProduct,
  type ProductQuery,
  type ProjectProduct,
  productPageSchema,
  projectProductSchema,
} from "@drilling/contracts/inventory"
import { api } from "../../lib/api"

const products = api["project-products"]
const lock = (id: string) => api({ entity: "project-products" })({ id }).lock

export function productError(error: unknown) {
  const result = errorResponse.safeParse(error)
  if (result.success) {
    if (import.meta.env.DEV && result.data.code === "ACCESS_DENIED") {
      return "Product access denied. Check INVENTORY_LOCAL and the organization, project and actor IDs in the API environment."
    }
    return result.data.message
  }
  return "Could not reach the product service or verify its response."
}

export async function listProducts(query: ProductQuery, signal: AbortSignal) {
  const { data, error } = await products.get({ query, fetch: { signal } })
  if (error) throw error.value
  return productPageSchema.parse(data)
}

export async function createProduct(input: CreateProjectProduct) {
  const { data, error } = await products.post(input)
  if (error) throw error.value
  return projectProductSchema.parse(data)
}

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
  const { data, error } = await products({ project_product_id: row.id }).price.patch({
    lock_id,
    expected_version: row.version,
    unit_price,
  })
  if (error) throw error.value
  return projectProductSchema.parse(data)
}
