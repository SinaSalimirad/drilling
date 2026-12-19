import { sql } from "drizzle-orm"
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { rigs } from "./rig.schema"
import { id, timestamps } from "./shared/columns.schema"
import { wells } from "./well.schema"

// Migration 0007 adds PostgreSQL exclusion constraints for both timelines.
export const rigAssignments = pgTable(
  "rig_assignments",
  {
    ...id,
    ...timestamps,
    project_id: uuid().notNull(),
    well_id: uuid().notNull(),
    rig_id: uuid().notNull(),
    effective_from: date().notNull(),
    effective_to: date(),
    remarks: text(),
    version: integer().notNull().default(1),
  },
  (t) => [
    foreignKey({
      name: "rig_assignments_well_fk",
      columns: [t.project_id, t.well_id],
      foreignColumns: [wells.project_id, wells.id],
    }),
    foreignKey({
      name: "rig_assignments_rig_fk",
      columns: [t.project_id, t.rig_id],
      foreignColumns: [rigs.project_id, rigs.id],
    }),
    check(
      "rig_assignments_period",
      sql`version > 0 and (effective_to is null or effective_to > effective_from)`,
    ),
    uniqueIndex("rig_assignments_well_start").on(t.well_id, t.effective_from),
    index("rig_assignments_rig_end").on(t.rig_id, t.effective_to),
  ],
)
