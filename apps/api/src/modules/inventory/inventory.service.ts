import {
  createInventorySchema,
  inventoryHistorySchema,
  inventoryPageSchema,
  inventoryQuery,
  inventoryRowSchema,
  inventorySectionsSchema,
  inventoryWellsSchema,
  pageQuery,
  restoreInventorySchema,
  updateInventorySchema,
  type WriteGuard,
  writeGuardSchema,
} from "@drilling/contracts/inventory"
import { type DB, db, type Transaction } from "@drilling/db"
import {
  type Editor,
  history,
  type Resource,
  readVersion,
  recordVersion,
} from "@drilling/db/history"
import {
  changeMovement,
  differentSection,
  findMovement,
  findProject,
  findSection,
  findWell,
  insertMovement,
  inspectStock,
  inventorySections,
  inventorySheet,
  inventoryWells,
  type MovementRow,
  projectProduct,
} from "@drilling/db/inventory"
import type { z } from "zod"
import { ApiError } from "../../errors/api-error"
import { finishEdit, verifyEdit } from "../../shared/editing"
import { pagination } from "../../shared/pagination"
import { mergeMovements, presentInventoryRow, unchanged } from "./stock"

function target(id: string): Resource {
  return { entity: "inventory", entity_id: id }
}

export function listInventoryWells(editor: Editor, query: z.infer<typeof pageQuery>) {
  const page = pagination(pageQuery.parse(query))
  return db.transaction(
    async (tx) => {
      const project = await findProject(tx, editor)
      if (!project) throw new ApiError("RESOURCE_NOT_FOUND")
      const { total, data } = await inventoryWells(tx, editor, page)
      return inventoryWellsSchema.parse({ project, ...page.info(total), data })
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  )
}

export function listInventorySections(
  editor: Editor,
  wellId: string,
  query: z.infer<typeof pageQuery>,
) {
  const page = pagination(pageQuery.parse(query))
  return db.transaction(
    async (tx) => {
      if (!(await findWell(tx, editor, wellId))) throw new ApiError("RESOURCE_NOT_FOUND")
      const { total, data } = await inventorySections(tx, wellId, page)
      return inventorySectionsSchema.parse({ ...page.info(total), data })
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  )
}

export function listInventory(
  editor: Editor,
  wellId: string,
  query: z.infer<typeof inventoryQuery>,
) {
  const { operational_date, project_product_id, ...params } = inventoryQuery.parse(query)
  const page = pagination(params)
  return db.transaction(
    async (tx) => {
      if (!(await findWell(tx, editor, wellId))) throw new ApiError("RESOURCE_NOT_FOUND")
      const { rows, total } = await inventorySheet(tx, editor, wellId, operational_date, page, {
        projectProductId: project_product_id,
      })
      return inventoryPageSchema.parse({ ...page.info(total), data: rows.map(presentInventoryRow) })
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  )
}

async function currentSheetRow(tx: Transaction, editor: Editor, row: MovementRow) {
  const { rows } = await inventorySheet(
    tx,
    editor,
    row.well_id,
    row.operational_date,
    { limit: 1, offset: 0 },
    { id: row.id, projectProductId: row.project_product_id },
  )
  return inventoryRowSchema.parse(presentInventoryRow(rows[0]))
}

async function checkTimeline(tx: Transaction, row: MovementRow) {
  const checks = await inspectStock(tx, row.well_id, row.project_product_id)
  if (checks.late_initial) throw new ApiError("INITIAL_NOT_FIRST")
  if (checks.negative_balance) throw new ApiError("NEGATIVE_STOCK")
  if (
    !row.deleted_at &&
    (await differentSection(tx, row.well_id, row.operational_date, row.section_id))
  ) {
    throw new ApiError("SECTION_CONFLICT")
  }
}

export function createInventory(
  editor: Editor,
  wellId: string,
  body: z.infer<typeof createInventorySchema>,
  executor: DB | Transaction = db,
) {
  const input = createInventorySchema.parse(body)
  return executor.transaction(
    async (tx) => {
      if (
        !(await findWell(tx, editor, wellId, true)) ||
        !(await findSection(tx, wellId, input.section_id)) ||
        !(await projectProduct(tx, editor, input.project_product_id))
      ) {
        throw new ApiError("RESOURCE_NOT_FOUND")
      }
      const row = await insertMovement(tx, {
        ...input,
        project_id: editor.project_id,
        well_id: wellId,
      })
      await checkTimeline(tx, row)
      const snapshot = await currentSheetRow(tx, editor, row)
      await recordVersion(tx, editor, target(row.id), "create", row.version, snapshot)
      return snapshot
    },
    { isolationLevel: "read committed" },
  )
}

type Mutation =
  | { operation: "update"; body: z.infer<typeof updateInventorySchema> }
  | { operation: "delete"; body: WriteGuard }
  | { operation: "restore"; body: z.infer<typeof restoreInventorySchema> }

export function mutateInventory(editor: Editor, id: string, mutation: Mutation) {
  const resource = target(id)
  const guard = writeGuardSchema.parse({
    lock_id: mutation.body.lock_id,
    expected_version: mutation.body.expected_version,
  })
  return db.transaction(
    async (tx) => {
      const original = await findMovement(tx, editor, id)
      if (!original || !(await findWell(tx, editor, original.well_id, true)))
        throw new ApiError("RESOURCE_NOT_FOUND")
      // Read again after the well lock. A concurrent editor may have committed while we waited.
      const row = await findMovement(tx, editor, id)
      if (
        !row ||
        (row.deleted_at && mutation.operation !== "restore") ||
        !(await projectProduct(tx, editor, row.project_product_id))
      ) {
        throw new ApiError("RESOURCE_NOT_FOUND")
      }
      await verifyEdit(tx, editor, resource, guard, row.version)
      let next = {
        initial: row.initial,
        received: row.received,
        used: row.used,
        returned: row.returned,
      }
      if (mutation.operation === "restore") {
        const input = restoreInventorySchema.parse(mutation.body)
        const source = await readVersion(tx, editor, resource, input.version_id)
        if (!source || source.operation === "delete") throw new ApiError("RESOURCE_NOT_FOUND")
        const snapshot = inventoryRowSchema.parse(source.snapshot)
        next = {
          initial: snapshot.initial,
          received: snapshot.daily_received,
          used: snapshot.daily_used,
          returned: snapshot.daily_returned,
        }
      } else if (mutation.operation === "update") {
        next = mergeMovements(row, updateInventorySchema.parse(mutation.body).changes)
      }
      const removing = mutation.operation === "delete"
      if (!removing && !row.deleted_at && unchanged(row, next)) {
        const current = await currentSheetRow(tx, editor, row)
        await finishEdit(tx, editor, resource, guard)
        return current
      }
      const before = removing ? await currentSheetRow(tx, editor, row) : null
      const saved = await changeMovement(tx, row, {
        ...next,
        deleted_at: removing ? new Date() : null,
        deleted_by: removing ? editor.actor_id : null,
      })
      if (!saved) throw new ApiError("VERSION_CONFLICT")
      await checkTimeline(tx, saved)
      const result = before
        ? { ...before, version: saved.version }
        : await currentSheetRow(tx, editor, saved)
      await recordVersion(tx, editor, resource, mutation.operation, saved.version, result)
      await finishEdit(tx, editor, resource, guard)
      return result
    },
    { isolationLevel: "read committed" },
  )
}

export function inventoryHistory(editor: Editor, id: string, query: z.infer<typeof pageQuery>) {
  const page = pagination(pageQuery.parse(query))
  return db.transaction(
    async (tx) => {
      if (!(await findMovement(tx, editor, id))) throw new ApiError("RESOURCE_NOT_FOUND")
      const { data, total } = await history(tx, editor, target(id), page)
      return inventoryHistorySchema.parse({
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
