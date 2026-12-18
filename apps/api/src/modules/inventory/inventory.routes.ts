import { errorResponse } from "@drilling/contracts/errors"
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
import type { Editor } from "@drilling/db/history"
import { Elysia } from "elysia"
import { z } from "zod"
import { ApiError, failure } from "../../errors/api-error"
import {
  createInventory,
  inventoryHistory,
  listInventory,
  listInventorySections,
  listInventoryWells,
  mutateInventory,
} from "./inventory.service"
import { cancelLease, editLease } from "./leases"
import { localWebOrigin } from "./local"
import {
  changePrice,
  createProjectProduct,
  deleteProjectProducts,
  getProjectProduct,
  listProducts,
  priceHistory,
  updateProjectProduct,
} from "./prices"

const failures = {
  400: errorResponse,
  403: errorResponse,
  404: errorResponse,
  409: errorResponse,
  415: errorResponse,
  422: errorResponse,
  500: errorResponse,
  503: errorResponse,
}

export type InventoryAccess = { editor: Editor; leaseSeconds: number }
export type ResolveAccess = (request: Request) => InventoryAccess | Promise<InventoryAccess>

export function inventoryApi(resolve: ResolveAccess) {
  return new Elysia({ prefix: "/api/v1" })
    .onError(({ error, code, set }) => {
      const requestId = String(set.headers["x-request-id"] ?? crypto.randomUUID())
      if (code === "VALIDATION" && error.type !== "response") {
        const issues = error.all.map((issue) => ({
          path: issue.path.split("/").filter(Boolean),
          message: "Invalid field.",
        }))
        return failure(new ApiError("INVALID_INPUT", issues), requestId)
      }
      if (code === "PARSE") return failure(new ApiError("BAD_REQUEST"), requestId)
      if (code === "NOT_FOUND") return failure(new ApiError("RESOURCE_NOT_FOUND"), requestId)
      return failure(error, requestId)
    })
    .derive(async ({ request, set }) => {
      set.headers["x-request-id"] = crypto.randomUUID()
      set.headers["cache-control"] = "no-store"
      // Allow the configured local UI to read denied responses as well.
      const origin = request.headers.get("origin")
      if (origin && origin === localWebOrigin) {
        set.headers["access-control-allow-origin"] = origin
        set.headers.vary = "Origin"
      }
      const access = await resolve(request)
      if (
        request.method !== "GET" &&
        request.method !== "OPTIONS" &&
        request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
          "application/json"
      ) {
        throw new ApiError("UNSUPPORTED_MEDIA_TYPE")
      }
      return access
    })
    .options("/*", ({ set, status }) => {
      set.headers["access-control-allow-methods"] = "GET, POST, PATCH, DELETE"
      set.headers["access-control-allow-headers"] = "Content-Type"
      return status(204)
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
