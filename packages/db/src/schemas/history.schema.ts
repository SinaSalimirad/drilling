import {
  foreignKey,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core"
import { projects } from "./project.schema"
import { id } from "./shared/columns.schema"

const scopeColumns = () => ({
  organization_id: uuid().notNull(),
  project_id: uuid().notNull(),
  entity: text().notNull(),
  entity_id: uuid().notNull(),
  actor_id: uuid().notNull(),
})

export const businessVersions = pgTable(
  "business_versions",
  {
    ...id,
    ...scopeColumns(),
    version: integer().notNull(),
    operation: text().notNull(),
    snapshot: jsonb().notNull(),
    recorded_at: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: "business_versions_project_fk",
      columns: [table.organization_id, table.project_id],
      foreignColumns: [projects.organization_id, projects.id],
    }),
    unique("business_versions_entity_version_unique").on(
      table.project_id,
      table.entity,
      table.entity_id,
      table.version,
    ),
  ],
)

export const auditEvents = pgTable("audit_events", {
  ...id,
  version_id: uuid()
    .notNull()
    .unique()
    .references(() => businessVersions.id),
  action: text().notNull(),
  actor_id: uuid().notNull(),
  recorded_at: timestamp({ withTimezone: true }).defaultNow().notNull(),
})

export const editLocks = pgTable(
  "edit_locks",
  {
    ...scopeColumns(),
    session_id: uuid().notNull(),
    lock_id: uuid().notNull(),
    expires_at: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.project_id, t.entity, t.entity_id] }),
    foreignKey({
      name: "edit_locks_project_fk",
      columns: [t.organization_id, t.project_id],
      foreignColumns: [projects.organization_id, projects.id],
    }),
  ],
)
