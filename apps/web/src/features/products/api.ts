import { errorResponse } from "@drilling/contracts/errors"
import {
  type CreateProjectProduct,
  type DeleteProjectProducts,
  deletedProductsSchema,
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
