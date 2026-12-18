import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm"
import type { Transaction } from "../client"
import { inventories } from "../schemas/inventory.schema"
import { productMetaData, products } from "../schemas/product.schema"
import { projects } from "../schemas/project.schema"
import { sections } from "../schemas/section.schema"
import { wells } from "../schemas/well.schema"
import type { Editor, Page, ProjectScope } from "../types/scope.type"

export { inspectStock } from "./inventory-stock"

export async function inventoryWells(tx: Transaction, scope: ProjectScope, page: Page) {
  const filter = and(
    eq(wells.project_id, scope.project_id),
    eq(projects.organization_id, scope.organization_id),
  )
  const query = tx
    .select({ id: wells.id, name: wells.name })
    .from(wells)
    .innerJoin(projects, eq(projects.id, wells.project_id))
    .where(filter)
  const total = await tx.$count(query.as("project_wells"))
  const data = await query.orderBy(wells.name, wells.id).limit(page.limit).offset(page.offset)
  return { total, data }
}

export async function findWell(
  tx: Transaction,
  scope: ProjectScope,
  wellId: string,
  write = false,
) {
  const query = tx
    .select({ id: wells.id })
    .from(wells)
    .innerJoin(projects, eq(wells.project_id, projects.id))
    .where(
      and(
        eq(wells.id, wellId),
        eq(projects.id, scope.project_id),
        eq(projects.organization_id, scope.organization_id),
      ),
    )
  // Writers acquire this row first. Under READ COMMITTED later statements see prior commits.
  const [well] = await (write ? query.for("update", { of: wells }) : query)
  return well
}

export async function inventorySections(tx: Transaction, wellId: string, page: Page) {
  const filter = eq(sections.well_id, wellId)
  const total = await tx.$count(sections, filter)
  const data = await tx
    .select({ id: sections.id, name: sections.name })
    .from(sections)
    .where(filter)
    .orderBy(sections.name, sections.id)
    .limit(page.limit)
    .offset(page.offset)
  return { total, data }
}

export async function findSection(tx: Transaction, wellId: string, sectionId: string) {
  const [section] = await tx
    .select({ id: sections.id })
    .from(sections)
    .where(and(eq(sections.well_id, wellId), eq(sections.id, sectionId)))
    .for("key share")
  return section
}

export async function findMovement(tx: Transaction, scope: ProjectScope, id: string) {
  const [row] = await tx
    .select({ row: inventories })
    .from(inventories)
    .innerJoin(projects, eq(projects.id, inventories.project_id))
    .where(
      and(
        eq(projects.organization_id, scope.organization_id),
        eq(projects.id, scope.project_id),
        eq(inventories.id, id),
      ),
    )
  return row?.row
}

export async function differentSection(
  tx: Transaction,
  wellId: string,
  day: string,
  sectionId: string,
) {
  const [other] = await tx
    .select({ id: inventories.id })
    .from(inventories)
    .where(
      and(
        eq(inventories.well_id, wellId),
        eq(inventories.operational_date, day),
        isNull(inventories.deleted_at),
        ne(inventories.section_id, sectionId),
      ),
    )
    .limit(1)
  return Boolean(other)
}

export async function insertMovement(tx: Transaction, input: typeof inventories.$inferInsert) {
  const [row] = await tx.insert(inventories).values(input).returning()
  return row
}

export type MovementRow = typeof inventories.$inferSelect
type Changes = Pick<
  MovementRow,
  "initial" | "used" | "received" | "returned" | "deleted_at" | "deleted_by"
>
export async function changeMovement(tx: Transaction, row: MovementRow, changes: Changes) {
  const [saved] = await tx
    .update(inventories)
    .set({ ...changes, version: row.version + 1 })
    .where(
      and(
        eq(inventories.id, row.id),
        eq(inventories.project_id, row.project_id),
        eq(inventories.version, row.version),
      ),
    )
    .returning()
  return saved
}

export async function projectProduct(
  tx: Transaction,
  scope: ProjectScope,
  id: string,
  write = false,
) {
  const query = tx
    .select({ metadata: productMetaData })
    .from(productMetaData)
    .innerJoin(projects, eq(productMetaData.project_id, projects.id))
    .where(
      and(
        eq(productMetaData.id, id),
        isNull(productMetaData.deleted_at),
        eq(projects.id, scope.project_id),
        eq(projects.organization_id, scope.organization_id),
      ),
    )
  const [result] = await (write
    ? query.for("update", { of: productMetaData })
    : query.for("share", { of: productMetaData }))
  return result?.metadata
}

// A product stays visible from its first active day. Only an exact-date movement
// supplies an editable ID, version, section and daily quantities.
export async function inventorySheet(
  tx: Transaction,
  scope: ProjectScope,
  wellId: string,
  day: string,
  page: Page,
  options: { id?: string; projectProductId?: string } = {},
) {
  const filter = sql`i.well_id=${wellId} AND i.project_id=${scope.project_id}
   AND i.operational_date<=${day}::date AND i.deleted_at IS NULL
   AND EXISTS(SELECT FROM projects WHERE id=i.project_id AND organization_id=${scope.organization_id})
   ${options.projectProductId ? sql`AND i.project_product_id=${options.projectProductId}` : sql.empty()}`
  const result = await tx.execute(sql`
  WITH eligible AS (
    SELECT i.project_product_id, min(i.operational_date) AS first_day
    FROM ${inventories} i WHERE ${filter}
    GROUP BY i.project_product_id
  ), displayed AS (
    SELECT e.project_product_id, e.first_day, d.id, d.section_id, d.version,
      d.initial,d.received,d.used,d.returned,
      p.name AS product_name, p.unit, p.size, m.unit_price, m.version AS price_version
    FROM eligible e
    JOIN products_meta_data m ON m.id=e.project_product_id AND m.project_id=${scope.project_id}
    JOIN products p ON p.id=m.product_id
    LEFT JOIN ${inventories} d ON d.project_product_id=e.project_product_id
      AND d.well_id=${wellId} AND d.operational_date=${day}::date AND d.deleted_at IS NULL
    ${options.id ? sql`WHERE d.id=${options.id}` : sql.empty()}
    ORDER BY p.name,e.project_product_id LIMIT ${page.limit} OFFSET ${page.offset}
  )
  SELECT d.id,${wellId}::uuid AS well_id,d.project_product_id,d.section_id,d.version,
    ${day}::text AS operational_date,d.first_day<${day}::date AS has_prior,
    d.product_name,d.unit,d.size::float8 AS size,d.unit_price::text AS unit_price,d.price_version,
    d.initial,d.received AS daily_received,d.used AS daily_used,d.returned AS daily_returned,
    t.initial_stock::float8 AS initial_stock,t.section_used::float8 AS section_used,
    t.monthly_received::float8 AS monthly_received,t.monthly_used::float8 AS monthly_used,
    t.cumulative_received::float8 AS cumulative_received,t.cumulative_used::float8 AS cumulative_used,
    t.cumulative_returned::float8 AS cumulative_returned
  FROM displayed d
  CROSS JOIN LATERAL (
    SELECT sum(h.initial) AS initial_stock,
      sum(h.used) FILTER (WHERE h.section_id=d.section_id) AS section_used,
      sum(h.received) FILTER (WHERE h.operational_date>=date_trunc('month',${day}::date::timestamp)) AS monthly_received,
      sum(h.used) FILTER (WHERE h.operational_date>=date_trunc('month',${day}::date::timestamp)) AS monthly_used,
      sum(h.received) AS cumulative_received,sum(h.used) AS cumulative_used,sum(h.returned) AS cumulative_returned
    FROM ${inventories} h
    WHERE h.well_id=${wellId} AND h.project_product_id=d.project_product_id
      AND h.operational_date<=${day}::date AND h.deleted_at IS NULL
  ) t
  ORDER BY d.product_name,d.project_product_id
 `)
  if (options.id) return { rows: result.rows, total: result.rows.length }
  const count = await tx.execute<{ total: number }>(
    sql`SELECT count(DISTINCT i.project_product_id)::int AS total FROM ${inventories} i WHERE ${filter}`,
  )
  return { rows: result.rows, total: count.rows[0].total }
}

export async function findProject(tx: Transaction, scope: ProjectScope) {
  const [project] = await tx
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(
      and(eq(projects.id, scope.project_id), eq(projects.organization_id, scope.organization_id)),
    )
  return project
}

type ProductFilters = {
  id?: string
  search?: string
  unit?: typeof products.$inferSelect.unit
  sort_by?: "name" | "created_at"
  sort_order?: "asc" | "desc"
}

export async function listProjectProducts(
  tx: Transaction,
  scope: ProjectScope,
  page: Page,
  filters: ProductFilters = {},
) {
  const filter = and(
    eq(productMetaData.organization_id, scope.organization_id),
    eq(productMetaData.project_id, scope.project_id),
    isNull(productMetaData.deleted_at),
    filters.id ? eq(productMetaData.id, filters.id) : undefined,
    filters.unit ? eq(products.unit, filters.unit) : undefined,
    filters.search ? sql`strpos(lower(${products.name}), lower(${filters.search})) > 0` : undefined,
  )
  const query = tx
    .select({
      id: productMetaData.id,
      product_id: productMetaData.product_id,
      has_inventory_history: sql<boolean>`EXISTS (
        SELECT FROM ${inventories} i
        WHERE i.project_id=${scope.project_id} AND i.project_product_id=${productMetaData.id}
      )`.as("has_inventory_history"),
      created_at: productMetaData.created_at,
      updated_at: productMetaData.updated_at,
      unit_price: productMetaData.unit_price,
      version: productMetaData.version,
      origin: productMetaData.origin,
      product: {
        name: products.name,
        unit: products.unit,
        size: products.size,
        specific_gravity: products.specific_gravity,
      },
    })
    .from(productMetaData)
    .innerJoin(products, eq(products.id, productMetaData.product_id))
    .where(filter)
  const total = filters.id ? undefined : await tx.$count(query.as("matching_products"))
  const sort = filters.sort_order === "desc" ? desc : asc
  const column = filters.sort_by === "created_at" ? productMetaData.created_at : products.name
  const rows = await query
    .orderBy(sort(column), productMetaData.id)
    .limit(page.limit)
    .offset(page.offset)
  return {
    rows: rows.map((row) => ({
      ...row,
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    })),
    total: total ?? rows.length,
  }
}

// Includes deleted movements because they can still be restored.
export async function hasInventoryHistory(tx: Transaction, scope: ProjectScope, id: string) {
  const [movement] = await tx
    .select({ id: inventories.id })
    .from(inventories)
    .where(
      and(eq(inventories.project_id, scope.project_id), eq(inventories.project_product_id, id)),
    )
    .limit(1)
  return Boolean(movement)
}

export async function softDeleteProjectProduct(
  tx: Transaction,
  editor: Editor,
  id: string,
  version: number,
) {
  const now = new Date()
  const [row] = await tx
    .update(productMetaData)
    .set({ deleted_at: now, deleted_by: editor.actor_id, updated_at: now, version: version + 1 })
    .where(
      and(
        eq(productMetaData.organization_id, editor.organization_id),
        eq(productMetaData.project_id, editor.project_id),
        eq(productMetaData.id, id),
        eq(productMetaData.version, version),
        isNull(productMetaData.deleted_at),
      ),
    )
    .returning({ version: productMetaData.version, updated_at: productMetaData.updated_at })
  return row
}

export async function setContractPrice(
  tx: Transaction,
  scope: ProjectScope,
  id: string,
  version: number,
  price: string | null,
) {
  const [updated] = await tx
    .update(productMetaData)
    .set({ unit_price: price, version: version + 1 })
    .where(
      and(
        eq(productMetaData.id, id),
        isNull(productMetaData.deleted_at),
        eq(productMetaData.project_id, scope.project_id),
        eq(productMetaData.version, version),
      ),
    )
    .returning({ id: productMetaData.id })
  return updated
}

type CatalogProduct = Pick<
  typeof products.$inferInsert,
  "name" | "unit" | "size" | "specific_gravity"
>
type Contract = Pick<typeof productMetaData.$inferInsert, "origin">

export async function resolveCatalogProduct(
  tx: Transaction,
  organization_id: string,
  product: CatalogProduct,
) {
  // A concurrent project may have inserted the same catalog item. Read the
  // winning identity in a fresh READ COMMITTED statement without updating it.
  const [created] = await tx
    .insert(products)
    .values({ ...product, organization_id })
    .onConflictDoNothing()
    .returning({ id: products.id })
  const [item] = created
    ? [created]
    : await tx
        .select({ id: products.id })
        .from(products)
        .where(
          and(
            eq(products.organization_id, organization_id),
            sql`lower(${products.name})=lower(${product.name})`,
            eq(products.unit, product.unit),
            eq(products.size, product.size),
            product.specific_gravity == null
              ? isNull(products.specific_gravity)
              : eq(products.specific_gravity, product.specific_gravity),
          ),
        )
  return item.id
}

export async function addProjectProduct(
  tx: Transaction,
  scope: ProjectScope,
  product: CatalogProduct,
  contract: Contract,
) {
  const { organization_id, project_id } = scope
  const product_id = await resolveCatalogProduct(tx, organization_id, product)
  const [result] = await tx
    .insert(productMetaData)
    .values({ ...contract, organization_id, project_id, product_id })
    .returning({ id: productMetaData.id })
  return result.id
}

// Repoint only this project association. Other projects and historical catalog
// identities keep their original definitions.
export async function updateProductAssociation(
  tx: Transaction,
  scope: ProjectScope,
  id: string,
  version: number,
  origin: Contract["origin"],
  product_id: string,
) {
  const [updated] = await tx
    .update(productMetaData)
    .set({ product_id, origin, version: version + 1 })
    .where(
      and(
        eq(productMetaData.organization_id, scope.organization_id),
        eq(productMetaData.project_id, scope.project_id),
        eq(productMetaData.id, id),
        eq(productMetaData.version, version),
        isNull(productMetaData.deleted_at),
      ),
    )
    .returning({ id: productMetaData.id })
  return updated
}
