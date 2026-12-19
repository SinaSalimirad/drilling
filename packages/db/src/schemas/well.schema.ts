import { WELL_DESIGNATIONS, WELL_TYPES } from "@drilling/constants/well"
import { sql } from "drizzle-orm"
import {
  check,
  foreignKey,
  integer,
  pgEnum,
  pgTable,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { projects } from "./project.schema"
import { rigs } from "./rig.schema"
import { deleted, id, timestamps } from "./shared/columns.schema"

export const wellType = pgEnum("well_type", WELL_TYPES)
export const wellDesignation = pgEnum("well_designation", WELL_DESIGNATIONS)

export const wells = pgTable(
  "wells",
  {
    ...id,
    ...deleted,
    version: integer().notNull().default(1),
    project_id: uuid()
      .notNull()
      .references(() => projects.id),
    rig_id: uuid(),
    name: varchar({ length: 128 }).notNull(),
    designation: wellDesignation(),
    type: wellType().notNull(),
    ...timestamps,
  },
  (table) => [
    check("wells_legacy_rig_unused", sql`rig_id is null`),
    check("well_state", sql`version>0 and (deleted_at is null)=(deleted_by is null)`),
    unique("wells_project_id_id_unique").on(table.project_id, table.id),
    foreignKey({
      name: "wells_project_rig_fk",
      columns: [table.project_id, table.rig_id],
      foreignColumns: [rigs.project_id, rigs.id],
    }),
  ],
)
