import { sql } from "drizzle-orm"
import { check, integer, pgTable, unique, uuid, varchar } from "drizzle-orm/pg-core"
import { organizations } from "./organization.schema"
import { deleted, id, timestamps } from "./shared/columns.schema"

export const projects = pgTable(
  "projects",
  {
    ...id,
    ...deleted,
    version: integer().notNull().default(1),
    organization_id: uuid()
      .notNull()
      .references(() => organizations.id),
    name: varchar({ length: 128 }).notNull(),
    ...timestamps,
  },
  (table) => [
    check("project_state", sql`version>0 and (deleted_at is null)=(deleted_by is null)`),
    unique("projects_organization_id_id_unique").on(table.organization_id, table.id),
  ],
)
