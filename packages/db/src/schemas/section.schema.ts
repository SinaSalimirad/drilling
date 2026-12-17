import { pgTable } from "drizzle-orm/pg-core"
import { id, timestamps } from "./shared/columns.schema"

export const sections = pgTable("sections", {
  ...id,

  ...timestamps,
})
