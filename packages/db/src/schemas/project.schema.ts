import { pgTable, unique, uuid, varchar } from "drizzle-orm/pg-core"
import { organizations } from "./organization.schema"
import { id, timestamps } from "./shared/columns.schema"

export const projects = pgTable(
  "projects",
  {
    ...id,
    organization_id: uuid()
      .notNull()
      .references(() => organizations.id),
    name: varchar({ length: 128 }).notNull(),
    ...timestamps,
  },
  (table) => [unique("projects_organization_id_id_unique").on(table.organization_id, table.id)],
)
