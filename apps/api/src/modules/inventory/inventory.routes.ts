import {
  acknowledgeSchema,
  createInventorySchema,
  createProjectProductSchema,
  deletedProductsSchema,
  deleteProjectProductsSchema,
  editLeaseSchema,
  inventoryHistorySchema,
  inventoryPageSchema,
  inventoryQuery,
  inventoryRowSchema,
  inventorySectionsSchema,
  inventoryWellsSchema,
  leaseParams,
  leaseResponseSchema,
  pageQuery,
  priceHistorySchema,
  priceUpdateSchema,
  productPageSchema,
  productQuery,
  projectProductParams,
  projectProductSchema,
  restoreInventorySchema,
  rowParams,
  updateInventorySchema,
  updateProjectProductSchema,
  wellParams,
  writeGuardSchema,
} from "@drilling/contracts/inventory"
import { z } from "zod"
import { ApiError } from "../../errors/api-error"
import { failures, localApi } from "../../shared/local-api"
import {
  createInventory,
  inventoryHistory,
  listInventory,
  listInventorySections,
  listInventoryWells,
  mutateInventory,
} from "./inventory.service"
import { cancelLease, editLease } from "./leases"
import {
  changePrice,
  createProjectProduct,
  deleteProjectProducts,
  getProjectProduct,
  listProducts,
  priceHistory,
  updateProjectProduct,
} from "./prices"

const projectId = z.uuid().safeParse(Bun.env.INVENTORY_PROJECT_ID)

export function inventoryApi() {
  return localApi()
    .derive(({ operator }) => {
      if (!projectId.success) throw new ApiError("ACCESS_DENIED")
      return { editor: { ...operator, project_id: projectId.data }, leaseSeconds: 300 }
    })
    .get(
      "/wells/:well_id/sections",
      ({ editor, params, query }) => listInventorySections(editor, params.well_id, query),
      {
        params: wellParams,
        query: pageQuery,
        response: { 200: inventorySectionsSchema, ...failures },
      },
    )
    .get("/inventory-wells", ({ editor, query }) => listInventoryWells(editor, query), {
      query: pageQuery,
      response: { 200: inventoryWellsSchema, ...failures },
    })
    .get(
      "/wells/:well_id/inventory",
      ({ editor, params, query }) => listInventory(editor, params.well_id, query),
      {
        params: wellParams,
        query: inventoryQuery,
        response: { 200: inventoryPageSchema, ...failures },
      },
    )
    .post(
      "/wells/:well_id/inventory",
      async ({ editor, params, body, status }) =>
        status(201, await createInventory(editor, params.well_id, body)),
      {
        params: wellParams,
        body: createInventorySchema,
        response: { 201: inventoryRowSchema, ...failures },
      },
    )
    .patch(
      "/inventory/:inventory_id",
      ({ editor, params, body }) =>
        mutateInventory(editor, params.inventory_id, { operation: "update", body }),
      {
        params: rowParams,
        body: updateInventorySchema,
        response: { 200: inventoryRowSchema, ...failures },
      },
    )
    .delete(
      "/inventory/:inventory_id",
      async ({ editor, params, body }) => {
        const { id, version } = await mutateInventory(editor, params.inventory_id, {
          operation: "delete",
          body,
        })
        return { id, version }
      },
      {
        params: rowParams,
        body: writeGuardSchema,
        response: { 200: acknowledgeSchema, ...failures },
      },
    )
    .get(
      "/inventory/:inventory_id/versions",
      ({ editor, params, query }) => inventoryHistory(editor, params.inventory_id, query),
      {
        params: rowParams,
        query: pageQuery,
        response: { 200: inventoryHistorySchema, ...failures },
      },
    )
    .post(
      "/inventory/:inventory_id/restore",
      ({ editor, params, body }) =>
        mutateInventory(editor, params.inventory_id, { operation: "restore", body }),
      {
        params: rowParams,
        body: restoreInventorySchema,
        response: { 200: inventoryRowSchema, ...failures },
      },
    )
    .get("/project-products", ({ editor, query }) => listProducts(editor, query), {
      query: productQuery,
      response: { 200: productPageSchema, ...failures },
    })
    .get(
      "/project-products/:project_product_id",
      ({ editor, params }) => getProjectProduct(editor, params.project_product_id),
      {
        params: projectProductParams,
        response: { 200: projectProductSchema, ...failures },
      },
    )
    .post(
      "/project-products",
      async ({ editor, body, status }) => status(201, await createProjectProduct(editor, body)),
      {
        body: createProjectProductSchema,
        response: { 201: projectProductSchema, ...failures },
      },
    )
    .post(
      "/project-products/bulk-delete",
      ({ editor, body, leaseSeconds }) => deleteProjectProducts(editor, body, leaseSeconds),
      {
        body: deleteProjectProductsSchema,
        response: { 200: deletedProductsSchema, ...failures },
      },
    )
    .patch(
      "/project-products/:project_product_id",
      ({ editor, params, body }) => updateProjectProduct(editor, params.project_product_id, body),
      {
        params: projectProductParams,
        body: updateProjectProductSchema,
        response: { 200: projectProductSchema, ...failures },
      },
    )
    .patch(
      "/project-products/:project_product_id/price",
      ({ editor, params, body }) => changePrice(editor, params.project_product_id, body),
      {
        params: projectProductParams,
        body: priceUpdateSchema,
        response: { 200: projectProductSchema, ...failures },
      },
    )
    .post(
      "/project-products/:project_product_id/restore",
      ({ editor, params, body }) => changePrice(editor, params.project_product_id, body),
      {
        params: projectProductParams,
        body: restoreInventorySchema,
        response: { 200: projectProductSchema, ...failures },
      },
    )
    .get(
      "/project-products/:project_product_id/versions",
      ({ editor, params, query }) => priceHistory(editor, params.project_product_id, query),
      {
        params: projectProductParams,
        query: pageQuery,
        response: { 200: priceHistorySchema, ...failures },
      },
    )
    .post(
      "/:entity/:id/lock",
      ({ editor, params, leaseSeconds }) =>
        editLease(editor, params, { action: "acquire" }, leaseSeconds),
      {
        params: leaseParams,
        body: z.strictObject({}),
        response: { 200: leaseResponseSchema, ...failures },
      },
    )
    .post(
      "/:entity/:id/lock/renew",
      ({ editor, params, body, leaseSeconds }) =>
        editLease(editor, params, { action: "renew", ...body }, leaseSeconds),
      {
        params: leaseParams,
        body: editLeaseSchema,
        response: { 200: leaseResponseSchema, ...failures },
      },
    )
    .delete(
      "/:entity/:id/lock",
      ({ editor, params, body }) => cancelLease(editor, params, body.lock_id),
      {
        params: leaseParams,
        body: editLeaseSchema,
        response: { 200: z.strictObject({ released: z.boolean() }), ...failures },
      },
    )
}
