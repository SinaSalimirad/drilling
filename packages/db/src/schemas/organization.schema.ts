import { pgTable, text, varchar } from "drizzle-orm/pg-core"
import { id, timestamps } from "./shared/columns.schema"

export const organizations = pgTable("organizations", {
  ...id,
  name: varchar({ length: 128 }).notNull(),
  avatar: text(), // base64
  ...timestamps,
})
