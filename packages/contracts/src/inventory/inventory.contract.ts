import { z } from "zod"
import { priceSchema, productOriginSchema, productSchema } from "../products/product.contract"

// The four stored quantities are PostgreSQL integers. Totals can exceed this range.
const quantity = z.int32().nonnegative()

export const movementsSchema = z.strictObject({
  initial: quantity,
  received: quantity,
  used: quantity,
  returned: quantity,
})

export const movementChangesSchema = movementsSchema
  .partial()
  .refine(
    (changes) => Object.values(changes).some((value) => value !== undefined),
    "Provide at least one movement.",
  )
export type Movements = z.infer<typeof movementsSchema>
export type MovementChanges = z.infer<typeof movementChangesSchema>

export const wellParams = z.strictObject({ well_id: z.uuid() })
export const rowParams = z.strictObject({ inventory_id: z.uuid() })
export const operationalDate = z.iso
  .date()
  .refine((value) => !value.startsWith("0000-"), "Invalid year.")
export const pageQuery = z.strictObject({
  page: z
    .string()
    .regex(/^[1-9]\d{0,6}$/)
    .optional(),
  page_size: z
    .string()
    .regex(/^(?:[1-9]\d?|100)$/)
    .optional(),
})
export const inventoryQuery = pageQuery.extend({
  operational_date: operationalDate,
  project_product_id: z.uuid().optional(),
})
export const createInventorySchema = movementsSchema.extend({
  project_product_id: z.uuid(),
  section_id: z.uuid(),
  operational_date: operationalDate,
})
export type CreateInventory = z.infer<typeof createInventorySchema>

const total = z.int().nonnegative()
export const inventoryTotalsSchema = z.strictObject({
  initial_stock: total,
  daily_received: quantity,
  daily_used: quantity,
  daily_returned: quantity,
  section_used: total,
  monthly_received: total,
  monthly_used: total,
  cumulative_received: total,
  cumulative_used: total,
  cumulative_returned: total,
  final_stock: total,
})
export type InventoryTotals = z.infer<typeof inventoryTotalsSchema>

export const inventoryRecordSchema = inventoryTotalsSchema.extend({
  id: z.uuid(),
  well_id: z.uuid(),
  project_product_id: z.uuid(),
  section_id: z.uuid(),
  operational_date: operationalDate,
  version: z.int32().positive(),
  price_version: z.int32().positive(),
  product_name: z.string().min(1).max(128),
  unit: productSchema.shape.unit,
  size: productSchema.shape.size,
  initial: quantity,
  has_prior: z.boolean().optional(), // Older snapshots predate opening balances.
  unit_price: priceSchema.nullable(),
})
export const inventoryRowSchema = inventoryRecordSchema.extend({
  package_label: z.string(),
  daily_cost: priceSchema.nullable(),
})
export type InventoryRow = z.infer<typeof inventoryRowSchema>

export const carriedRecordSchema = inventoryRecordSchema.extend({
  id: z.null(),
  version: z.null(),
  section_id: z.null(),
  initial: z.null(),
  has_prior: z.literal(true),
  daily_received: z.null(),
  daily_used: z.null(),
  daily_returned: z.null(),
  section_used: z.null(),
  monthly_received: total.nullable(),
  monthly_used: total.nullable(),
})
export const carriedRowSchema = carriedRecordSchema.extend({
  package_label: z.string(),
  daily_cost: z.null(),
})
export type CarriedRow = z.infer<typeof carriedRowSchema>
export type SheetRow = InventoryRow | CarriedRow

export const pageInfo = {
  page: z.int().positive(),
  page_size: z.int().positive(),
  total_items: z.int().nonnegative(),
  total_pages: z.int().nonnegative(),
}
const namedRecord = z.strictObject({ id: z.uuid(), name: z.string() })
export const inventorySectionsSchema = z.strictObject({
  ...pageInfo,
  data: z.array(namedRecord),
})
export const inventoryWellsSchema = z.strictObject({
  project: namedRecord,
  ...pageInfo,
  data: z.array(namedRecord),
})
export const inventoryPageSchema = z.strictObject({
  ...pageInfo,
  data: z.array(z.union([inventoryRowSchema, carriedRowSchema])),
})

export const editLeaseSchema = z.strictObject({ lock_id: z.uuid() })
export const leaseResponseSchema = editLeaseSchema.extend({ expires_at: z.iso.datetime() })
export const writeGuardSchema = editLeaseSchema.extend({ expected_version: z.int32().positive() })
export const updateInventorySchema = writeGuardSchema.extend({ changes: movementChangesSchema })
export const restoreInventorySchema = writeGuardSchema.extend({ version_id: z.uuid() })
export type WriteGuard = z.infer<typeof writeGuardSchema>
export const versionInfo = {
  version_id: z.uuid(),
  actor_id: z.uuid(),
  recorded_at: z.iso.datetime(),
  operation: z.enum(["create", "update", "delete", "restore"]),
}
export const inventoryVersionSchema = z.strictObject({
  ...versionInfo,
  snapshot: inventoryRowSchema,
})
export const inventoryHistorySchema = z.strictObject({
  ...pageInfo,
  data: z.array(inventoryVersionSchema),
})

export const productQuery = pageQuery.extend({
  search: z.string().trim().max(128).optional(),
  unit: productSchema.shape.unit.optional(),
  sort_by: z.enum(["name", "created_at"]).optional(),
  sort_order: z.enum(["asc", "desc"]).optional(),
})
export type ProductQuery = z.infer<typeof productQuery>

export const projectProductParams = z.strictObject({ project_product_id: z.uuid() })
export const createProjectProductSchema = z.strictObject({
  product: productSchema,
  origin: productOriginSchema,
})
export type CreateProjectProduct = z.infer<typeof createProjectProductSchema>
export const updateProjectProductSchema = createProjectProductSchema.extend(writeGuardSchema.shape)
export const MAX_PRODUCT_DELETIONS = 100
export const deleteProjectProductsSchema = z.strictObject({
  items: z
    .array(z.strictObject({ id: z.uuid().toLowerCase(), expected_version: z.int32().positive() }))
    .min(1)
    .max(MAX_PRODUCT_DELETIONS)
    .refine(
      (items) => new Set(items.map((item) => item.id)).size === items.length,
      "Duplicate product.",
    ),
})
export type DeleteProjectProducts = z.infer<typeof deleteProjectProductsSchema>
export const deletedProductsSchema = z.strictObject({ deleted_count: z.int().positive() })
export const priceUpdateSchema = writeGuardSchema.extend({ unit_price: priceSchema.nullable() })
export const projectProductSchema = z.strictObject({
  id: z.uuid(),
  product_id: z.uuid(),
  // Older version snapshots predate these fields.
  created_at: z.iso.datetime().optional(),
  updated_at: z.iso.datetime().optional(),
  deleted_at: z.iso.datetime().optional(),
  version: z.int32().positive(),
  origin: productOriginSchema,
  product: productSchema,
  unit_price: priceSchema.nullable(),
})
export type ProjectProduct = z.infer<typeof projectProductSchema>
export const catalogRowSchema = projectProductSchema.extend({ has_inventory_history: z.boolean() })
export type CatalogRow = z.infer<typeof catalogRowSchema>
export const productPageSchema = z.strictObject({
  project: namedRecord,
  ...pageInfo,
  data: z.array(catalogRowSchema),
})
export const priceHistorySchema = z.strictObject({
  ...pageInfo,
  data: z.array(z.strictObject({ ...versionInfo, snapshot: projectProductSchema })),
})
export const leaseParams = z.strictObject({
  entity: z.enum(["inventory", "project-products"]),
  id: z.uuid(),
})
export const acknowledgeSchema = z.strictObject({ id: z.uuid(), version: z.int32().positive() })
