import { pgTable, unique, uuid, varchar } from "drizzle-orm/pg-core"
import { id, timestamps } from "./shared/columns.schema"
import { wells } from "./well.schema"

export const sections = pgTable(
  "sections",
  {
    ...id,
    well_id: uuid()
      .notNull()
      .references(() => wells.id),
    name: varchar({ length: 128 }).notNull(),
    ...timestamps,
  },
  (table) => [unique("sections_well_id_id_unique").on(table.well_id, table.id)],
)
