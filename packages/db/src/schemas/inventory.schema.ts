import { sql } from "drizzle-orm"
import { check, date, foreignKey, integer, pgTable, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import { productMetaData } from "./product.schema"
import { sections } from "./section.schema"
import { deleted, id, timestamps } from "./shared/columns.schema"
import { wells } from "./well.schema"

export const inventories = pgTable(
  "inventories",
  {
    ...id,
    project_id: uuid().notNull(),
    well_id: uuid().notNull(),
    project_product_id: uuid().notNull(),
    section_id: uuid().notNull(),
    operational_date: date({ mode: "string" }).notNull(),
    initial: integer().notNull().default(0),
    used: integer().notNull().default(0),
    received: integer().notNull().default(0),
    returned: integer().notNull().default(0),
    version: integer().notNull().default(1),
    ...deleted,
    ...timestamps,
  },
  (table) => [
    foreignKey({
      name: "inventory_project_well_fk",
      columns: [table.project_id, table.well_id],
      foreignColumns: [wells.project_id, wells.id],
    }),
    foreignKey({
      name: "inventory_project_product_fk",
      columns: [table.project_id, table.project_product_id],
      foreignColumns: [productMetaData.project_id, productMetaData.id],
    }),
    foreignKey({
      name: "inventory_well_section_fk",
      columns: [table.well_id, table.section_id],
      foreignColumns: [sections.well_id, sections.id],
    }),
    uniqueIndex("inventory_active_day_product_unique")
      .on(table.well_id, table.project_product_id, table.operational_date)
      .where(sql`${table.deleted_at} is null`),
    check(
      "inventory_delete_metadata",
      sql`(${table.deleted_at} IS NULL) = (${table.deleted_by} IS NULL)`,
    ),
    check("inventory_initial_non_negative", sql`${table.initial} >= 0`),
    check("inventory_used_non_negative", sql`${table.used} >= 0`),
    check("inventory_received_non_negative", sql`${table.received} >= 0`),
    check("inventory_returned_non_negative", sql`${table.returned} >= 0`),
  ],
)
