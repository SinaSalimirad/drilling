import { sql } from "drizzle-orm"
import { check, integer, pgTable, uuid } from "drizzle-orm/pg-core"
import { id, timestamps } from "./shared/columns.schema"
import { wells } from "./well.schema"

export const inventories = pgTable(
  "inventory",
  {
    ...id,
    well_id: uuid()
      .notNull()
      .references(() => wells.id),
    initial: integer().notNull().default(0),
    used: integer().notNull().default(0),
    received: integer().notNull().default(0),
    returned: integer().notNull().default(0),
    ...timestamps,
  },
  (table) => [
    check("inventory_initial_non_negative", sql`${table.initial} >= 0`),
    check("inventory_used_non_negative", sql`${table.used} >= 0`),
    check("inventory_received_non_negative", sql`${table.received} >= 0`),
    check("inventory_returned_non_negative", sql`${table.returned} >= 0`),
  ],
)
