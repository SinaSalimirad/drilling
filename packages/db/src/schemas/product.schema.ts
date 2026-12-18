import { PRODUCT_UNITS, PROJECT_META_DATA_ORIGINS } from "@drilling/constants/product"
import { sql } from "drizzle-orm"
import {
  check,
  foreignKey,
  integer,
  numeric,
  pgEnum,
  pgTable,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { projects } from "./project.schema"
import { deleted, id, timestamps } from "./shared/columns.schema"

export const productUnit = pgEnum("product_unit", PRODUCT_UNITS)
export const productMetaDataOrigin = pgEnum("product_meta_data_origin", PROJECT_META_DATA_ORIGINS)

export const products = pgTable(
  "products",
  {
    ...id,
    organization_id: uuid().notNull(),
    name: varchar({ length: 128 }).notNull(),
    unit: productUnit("unit").notNull(),

    // For equipment, size stores a positive whole-number quantity.
    size: numeric({ precision: 6, scale: 2, mode: "number" }).notNull(),
    specific_gravity: numeric({ precision: 6, scale: 2, mode: "number" }),
    ...timestamps,
  },
  (table) => [
    unique("products_org_id_unique").on(table.organization_id, table.id),
    check("product_name_not_blank", sql`length(btrim(${table.name})) > 0`),
    // PostgreSQL numeric orders NaN above finite values.
    check("product_size_positive", sql`${table.size} > 0 AND ${table.size} < 'Infinity'::numeric`),
    check(
      "product_sg_positive",
      sql`${table.specific_gravity} > 0 AND ${table.specific_gravity} < 'Infinity'::numeric`,
    ),
    check(
      // Equipment uses size as a quantity and has no specific gravity.
      "product_equipment_measures",
      sql`${table.unit} <> 'equipment' OR (${table.size} = trunc(${table.size}) AND ${table.specific_gravity} IS NULL)`,
    ),
    // A product is unique by name + unit + size + specific gravity.
    // lower() makes name matching case-insensitive ("Barite" equals "barite").
    uniqueIndex("product_unique").on(
      table.organization_id,
      sql`lower(${table.name})`,
      table.unit,
      table.size,
      // Missing specific gravity must compare equal. Real values are positive.
      sql`coalesce(${table.specific_gravity}, -1)`,
    ),
  ],
)

export const productMetaData = pgTable(
  "products_meta_data",
  {
    ...id,
    organization_id: uuid().notNull(),
    project_id: uuid().notNull(),
    product_id: uuid().notNull(),
    origin: productMetaDataOrigin("origin").notNull(),
    unit_price: numeric(),
    version: integer().notNull().default(1),
    ...deleted,
    ...timestamps,
  },
  (table) => [
    foreignKey({
      name: "metadata_project_fk",
      columns: [table.organization_id, table.project_id],
      foreignColumns: [projects.organization_id, projects.id],
    }),
    foreignKey({
      name: "metadata_product_fk",
      columns: [table.organization_id, table.product_id],
      foreignColumns: [products.organization_id, products.id],
    }),
    check(
      "metadata_price_nonnegative",
      sql`${table.unit_price} >= 0 AND ${table.unit_price} < 'Infinity'::numeric`,
    ),
    check(
      "metadata_delete_pair",
      sql`(${table.deleted_at} IS NULL) = (${table.deleted_by} IS NULL)`,
    ),
    uniqueIndex("metadata_active_project_product_unique")
      .on(table.project_id, table.product_id)
      .where(sql`${table.deleted_at} is null`),
    unique("products_meta_data_project_id_id_unique").on(table.project_id, table.id),
  ],
)
