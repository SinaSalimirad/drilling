import { RIG_TYPES } from "@drilling/constants/rig"
import { METRES_PER_FOOT } from "@drilling/units"
import { sql } from "drizzle-orm"
import {
  check,
  doublePrecision,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { projects } from "./project.schema"
import { id, timestamps } from "./shared/columns.schema"

export const rigType = pgEnum("rig_type", RIG_TYPES)

export const rigs = pgTable(
  "rigs",
  {
    ...id,
    project_id: uuid()
      .notNull()
      .references(() => projects.id),
    name: varchar({ length: 128 }).notNull(),
    type: rigType().notNull(),
    water_depth: numeric({ mode: "number" }),
    water_depth_unit: text(),
    water_depth_ft: doublePrecision(),
    version: integer().notNull().default(1),
    ...timestamps,
  },
  (table) => [
    check(
      "rigs_water_depth_offshore_only",
      sql`${table.type} = 'offshore' OR ${table.water_depth} IS NULL`,
    ),
    check("rigs_identity", sql`version > 0 and name ~ '[^[:space:]]'`),
    check(
      "rigs_depth",
      sql`
      (type = 'onshore' and water_depth is null and water_depth_unit is null and water_depth_ft is null)
      or (type = 'offshore' and water_depth is not null and water_depth_unit is not null
        and water_depth_ft is not null and water_depth between 0 and 99999.99 and water_depth = trunc(water_depth, 2)
        and ((water_depth_unit = 'ft' and water_depth_ft = water_depth::double precision)
          or (water_depth_unit = 'm' and water_depth_ft = water_depth::double precision / ${sql.raw(String(METRES_PER_FOOT))}::double precision)))`,
    ),
    // The composite foreign key on wells must also match the rig's project.
    unique("rigs_project_id_id_unique").on(table.project_id, table.id),
  ],
)
