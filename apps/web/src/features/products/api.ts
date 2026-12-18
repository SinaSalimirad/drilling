import { errorResponse } from "@drilling/contracts/errors"
import {
  type CatalogRow,
  type CreateProjectProduct,
  type DeleteProjectProducts,
  deletedProductsSchema,
  leaseResponseSchema,
  type ProductQuery,
  productPageSchema,
  projectProductSchema,
} from "@drilling/contracts/inventory"
import { api } from "../../lib/api"

const products = api["project-products"]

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

export async function deleteProducts(input: DeleteProjectProducts) {
  const { data, error } = await products["bulk-delete"].post(input)
  if (error) throw error.value
  return deletedProductsSchema.parse(data)
}

const lock = (id: string) => api({ entity: "project-products" })({ id }).lock

export async function acquireProductLock(id: string) {
  const { data, error } = await lock(id).post({})
  if (error) throw error.value
  return leaseResponseSchema.parse(data).lock_id
}

export async function releaseProductLock(id: string, lock_id: string) {
  const { error } = await lock(id).delete({ lock_id })
  if (error) throw error.value
}

export type ProductEdit = { row: CatalogRow; lock_id: string }

export async function updateProduct({ row, lock_id }: ProductEdit, input: CreateProjectProduct) {
  const { data, error } = await products({ project_product_id: row.id }).patch({
    ...input,
    expected_version: row.version,
    lock_id,
  })
  if (error) throw error.value
  return projectProductSchema.parse(data)
}
