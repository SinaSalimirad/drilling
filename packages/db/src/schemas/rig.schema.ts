import { RIG_TYPES } from "@drilling/constants/rig"
import { sql } from "drizzle-orm"
import { check, numeric, pgEnum, pgTable, unique, uuid, varchar } from "drizzle-orm/pg-core"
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
    water_depth: numeric({ precision: 7, scale: 2, mode: "number" }),
    ...timestamps,
  },
  (table) => [
    check(
      "rigs_water_depth_offshore_only",
      sql`${table.type} = 'offshore' OR ${table.water_depth} IS NULL`,
    ),
    // The composite foreign key on wells must also match the rig's project.
    unique("rigs_project_id_id_unique").on(table.project_id, table.id),
  ],
)
