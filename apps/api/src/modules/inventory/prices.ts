import {
  createProjectProductSchema,
  deleteProjectProductsSchema,
  pageQuery,
  priceHistorySchema,
  priceUpdateSchema,
  productPageSchema,
  productQuery,
  projectProductSchema,
  restoreInventorySchema,
  updateProjectProductSchema,
} from "@drilling/contracts/inventory"
import { type DB, db, type Transaction } from "@drilling/db"
import {
  acquireLock,
  type Editor,
  history,
  type Resource,
  readVersion,
  recordVersion,
} from "@drilling/db/history"
import {
  addProjectProduct,
  findProject,
  hasInventoryHistory,
  listProjectProducts,
  projectProduct,
  resolveCatalogProduct,
  setContractPrice,
  softDeleteProjectProduct,
  updateProductAssociation,
} from "@drilling/db/inventory"
import type { z } from "zod"
import { ApiError } from "../../errors/api-error"
import { finishEdit, verifyEdit } from "../../shared/editing"
import { pagination } from "../../shared/pagination"

export function listProducts(editor: Editor, query: z.infer<typeof productQuery>) {
  const filters = productQuery.parse(query)
  const page = pagination(filters)
  return db.transaction(
    async (tx) => {
      const project = await findProject(tx, editor)
      if (!project) throw new ApiError("RESOURCE_NOT_FOUND")
      const { rows, total } = await listProjectProducts(tx, editor, page, filters)
      return productPageSchema.parse({ project, ...page.info(total), data: rows })
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  )
}

async function productSnapshot(tx: Transaction, editor: Editor, id: string) {
  const { rows } = await listProjectProducts(tx, editor, pageForOne, { id })
  if (!rows.length) throw new ApiError("RESOURCE_NOT_FOUND")
  const { has_inventory_history: _history, ...snapshot } = rows[0]
  return projectProductSchema.parse(snapshot)
}

export function getProjectProduct(editor: Editor, id: string) {
  return db.transaction((tx) => productSnapshot(tx, editor, id), { accessMode: "read only" })
}

function samePrice(a: string | null, b: string | null) {
  const normalize = (value: string | null) =>
    value?.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value
  return normalize(a) === normalize(b)
}

export function changePrice(
  editor: Editor,
  id: string,
  body: z.infer<typeof priceUpdateSchema> | z.infer<typeof restoreInventorySchema>,
  executor: DB | Transaction = db,
) {
  const input =
    "version_id" in body ? restoreInventorySchema.parse(body) : priceUpdateSchema.parse(body)
  const target: Resource = { entity: "project_product", entity_id: id }
  return executor.transaction(async (tx) => {
    const current = await projectProduct(tx, editor, id, true)
    if (!current) throw new ApiError("RESOURCE_NOT_FOUND")
    await verifyEdit(tx, editor, target, input, current.version)
    let price: string | null
    if ("version_id" in input) {
      const source = await readVersion(tx, editor, target, input.version_id)
      if (!source) throw new ApiError("RESOURCE_NOT_FOUND")
      price = projectProductSchema.parse(source.snapshot).unit_price
    } else {
      price = input.unit_price
    }
    const changed = !samePrice(current.unit_price, price)
    if (changed && !(await setContractPrice(tx, editor, id, current.version, price)))
      throw new ApiError("VERSION_CONFLICT")
    const snapshot = await productSnapshot(tx, editor, id)
    if (changed)
      await recordVersion(
        tx,
        editor,
        target,
        "version_id" in input ? "restore" : "update",
        snapshot.version,
        snapshot,
      )
    await finishEdit(tx, editor, target, input)
    return snapshot
  })
}

export function priceHistory(editor: Editor, id: string, query: z.infer<typeof pageQuery>) {
  const page = pagination(pageQuery.parse(query))
  return db.transaction(
    async (tx) => {
      const { data, total } = await history(
        tx,
        editor,
        { entity: "project_product", entity_id: id },
        page,
      )
      if (!total) throw new ApiError("RESOURCE_NOT_FOUND")
      return priceHistorySchema.parse({
        ...page.info(total),
        data: data.map((row) => ({
          version_id: row.id,
          actor_id: row.actor_id,
          recorded_at: row.recorded_at.toISOString(),
          operation: row.operation,
          snapshot: row.snapshot,
        })),
      })
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  )
}
const pageForOne = { limit: 1, offset: 0 }

export function createProjectProduct(
  editor: Editor,
  body: z.infer<typeof createProjectProductSchema>,
  executor: DB | Transaction = db,
) {
  const { product, origin } = createProjectProductSchema.parse(body)
  return executor.transaction(
    async (tx) => {
      if (!(await findProject(tx, editor, true))) throw new ApiError("RESOURCE_NOT_FOUND")
      const id = await addProjectProduct(tx, editor, product, {
        origin,
      })
      const snapshot = await productSnapshot(tx, editor, id)
      await recordVersion(
        tx,
        editor,
        { entity: "project_product", entity_id: id },
        "create",
        snapshot.version,
        snapshot,
      )
      return snapshot
    },
    { isolationLevel: "read committed" },
  )
}

export function updateProjectProduct(
  editor: Editor,
  id: string,
  body: z.infer<typeof updateProjectProductSchema>,
) {
  const input = updateProjectProductSchema.parse(body)
  const target: Resource = { entity: "project_product", entity_id: id }
  return db.transaction(async (tx) => {
    const current = await projectProduct(tx, editor, id, true)
    if (!current) throw new ApiError("RESOURCE_NOT_FOUND")
    await verifyEdit(tx, editor, target, input, current.version)
    const previous = await productSnapshot(tx, editor, id)
    const before = previous.product
    const next = input.product
    const detailsChanged =
      before.name !== next.name ||
      before.unit !== next.unit ||
      before.size !== next.size ||
      before.specific_gravity !== next.specific_gravity
    if (detailsChanged && (await hasInventoryHistory(tx, editor, id)))
      throw new ApiError("PRODUCT_DETAILS_LOCKED")
    // Catalog uniqueness ignores name casing. Resolve identity before deciding
    // whether this edit needs a version.
    const productId = detailsChanged
      ? await resolveCatalogProduct(tx, editor.organization_id, next)
      : previous.product_id
    if (productId === previous.product_id && previous.origin === input.origin) {
      await finishEdit(tx, editor, target, input)
      return previous
    }
    const updated = await updateProductAssociation(
      tx,
      editor,
      id,
      current.version,
      input.origin,
      productId,
    )
    if (!updated) throw new ApiError("VERSION_CONFLICT")
    const snapshot = await productSnapshot(tx, editor, id)
    await recordVersion(tx, editor, target, "update", snapshot.version, snapshot)
    await finishEdit(tx, editor, target, input)
    return snapshot
  })
}

// Both single and bulk deletes acquire short-lived locks only after confirmation.
// A fixed row order prevents overlapping requests from taking locks in reverse order.
export function deleteProjectProducts(
  editor: Editor,
  body: z.infer<typeof deleteProjectProductsSchema>,
  leaseSeconds: number,
) {
  const { items } = deleteProjectProductsSchema.parse(body)
  items.sort((a, b) => a.id.localeCompare(b.id))
  return db.transaction(
    async (tx) => {
      for (const { id, expected_version } of items) {
        const current = await projectProduct(tx, editor, id, true)
        if (!current) throw new ApiError("RESOURCE_NOT_FOUND")
        const target: Resource = { entity: "project_product", entity_id: id }
        const lock = await acquireLock(tx, editor, target, leaseSeconds)
        if (!lock) throw new ApiError("RESOURCE_LOCKED")
        const guard = { lock_id: lock.lock_id, expected_version }
        await verifyEdit(tx, editor, target, guard, current.version)
        if (await hasInventoryHistory(tx, editor, id)) throw new ApiError("PRODUCT_IN_USE")
        const previous = await productSnapshot(tx, editor, id)
        const deleted = await softDeleteProjectProduct(tx, editor, id, current.version)
        if (!deleted) throw new ApiError("VERSION_CONFLICT")
        const timestamp = deleted.updated_at.toISOString()
        const snapshot = projectProductSchema.parse({
          ...previous,
          version: deleted.version,
          updated_at: timestamp,
          deleted_at: timestamp,
        })
        await recordVersion(tx, editor, target, "delete", deleted.version, snapshot)
        await finishEdit(tx, editor, target, guard)
      }
      return { deleted_count: items.length }
    },
    { isolationLevel: "read committed" },
  )
}
