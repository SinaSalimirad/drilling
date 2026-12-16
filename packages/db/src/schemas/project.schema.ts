import { pgTable, varchar } from "drizzle-orm/pg-core"
import { id, timestamps } from "./shared/columns.schema"

export const projects = pgTable("projects", {
  ...id,
  name: varchar({ length: 128 }).notNull(),
  ...timestamps,
})
