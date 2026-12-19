import { sql } from "drizzle-orm"
import {
  check,
  foreignKey,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { projects } from "./project.schema"
import { id, timestamps } from "./shared/columns.schema"
import { wells } from "./well.schema"

export const unitPreferences = pgTable(
  "unit_preferences",
  {
    ...id,
    organization_id: uuid().notNull(),
    project_id: uuid().notNull(),
    well_id: uuid(),
    module: text(),
    mode: text().notNull(),
    units: jsonb().$type<Record<string, string>>().notNull(),
    precision: jsonb().$type<Record<string, number>>().notNull(),
    version: integer().notNull(),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      name: "unit_preferences_project_fk",
      columns: [t.organization_id, t.project_id],
      foreignColumns: [projects.organization_id, projects.id],
    }),
    foreignKey({
      name: "unit_preferences_well_fk",
      columns: [t.project_id, t.well_id],
      foreignColumns: [wells.project_id, wells.id],
    }),
    uniqueIndex("unit_preferences_project").on(t.project_id).where(sql`${t.well_id} is null`),
    uniqueIndex("unit_preferences_well").on(t.well_id).where(sql`${t.module} is null`),
    uniqueIndex("unit_preferences_module")
      .on(t.well_id, t.module)
      .where(sql`${t.module} is not null`),
    check(
      "unit_preferences_scope",
      sql`(${t.well_id} is null and ${t.module} is null and ${t.mode}='base') or
 (${t.well_id} is not null and (${t.module} is null or ${t.module} in ('geometry','pumps')) and ${t.mode} in ('inherited','partial','detached'))`,
    ),
    check(
      "unit_preferences_values",
      sql`${t.version}>0 and jsonb_typeof(${t.units})='object' and jsonb_typeof(${t.precision})='object' and (${t.mode}<>'inherited' or (${t.units}='{}'::jsonb and ${t.precision}='{}'::jsonb))`,
    ),
  ],
)
