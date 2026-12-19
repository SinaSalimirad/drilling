import { sql } from "drizzle-orm"
import {
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  uuid,
} from "drizzle-orm/pg-core"
import { deleted, id, timestamps } from "./shared/columns.schema"
import { wellbores } from "./wellbore.schema"

export const geometry = pgTable(
  "wellbore_geometry",
  {
    ...id,
    ...timestamps,
    ...deleted,
    well_id: uuid().notNull(),
    wellbore_id: uuid().notNull(),
    version: integer().notNull().default(1),
    name: text(),
    layer: text().notNull(),
    kind: text().notNull(),
    top_md_value: doublePrecision().notNull(),
    top_md_unit: text().notNull(),
    top_md_ft: doublePrecision().notNull(),
    bottom_md_value: doublePrecision().notNull(),
    bottom_md_unit: text().notNull(),
    bottom_md_ft: doublePrecision().notNull(),
    inside_diameter_value: doublePrecision(),
    inside_diameter_unit: text(),
    inside_diameter_in: doublePrecision(),
    diameter_value: doublePrecision().notNull(),
    diameter_unit: text().notNull(),
    diameter_in: doublePrecision().notNull(),
  },
  (t) => [
    foreignKey({
      name: "geometry_bore_fk",
      columns: [t.well_id, t.wellbore_id],
      foreignColumns: [wellbores.well_id, wellbores.id],
    }),
    index("geometry_owner").on(t.well_id, t.wellbore_id, t.layer),
    check(
      "geometry_identity",
      sql`version > 0 and (deleted_at is null) = (deleted_by is null) and (name is null or btrim(name) <> '') and layer in ('Actual','Planned') and kind in ('Hole section','Open hole','Casing','Liner','Tubing','Restriction')`,
    ),
    check(
      "geometry_interval",
      sql`top_md_unit in ('ft','m') and bottom_md_unit in ('ft','m')
 and top_md_value >= 0 and top_md_value < 'Infinity' and bottom_md_value > 0 and bottom_md_value < 'Infinity'
 and top_md_ft >= 0 and bottom_md_ft > top_md_ft and bottom_md_ft < 'Infinity'`,
    ),
    check(
      "geometry_tubular",
      sql`case when kind in ('Casing','Liner','Tubing') then
 num_nonnulls(inside_diameter_value,inside_diameter_unit,inside_diameter_in)=3 and inside_diameter_value>0 and inside_diameter_value<'Infinity'
 and inside_diameter_unit in ('in','mm') and inside_diameter_in>0 and inside_diameter_in<diameter_in
 else num_nonnulls(inside_diameter_value,inside_diameter_unit,inside_diameter_in)=0 end`,
    ),
    check(
      "geometry_diameter",
      sql`diameter_unit in ('in','mm') and diameter_value > 0 and diameter_value < 'Infinity' and diameter_in > 0 and diameter_in < 'Infinity'`,
    ),
  ],
)
