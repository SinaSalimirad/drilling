import { MEMBER_TYPES } from "@drilling/constants/member"
import { sql } from "drizzle-orm"
import {
  check,
  customType,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { organizations } from "./organization.schema"
import { id, timestamps } from "./shared/columns.schema"

// Use the same lowercase value for writes and bound username comparisons.
const username = customType<{ data: string; driverData: string }>({
  dataType: () => "varchar(64)",
  toDriver: (value) => value.toLowerCase(),
})

export const memberType = pgEnum("member_type", MEMBER_TYPES)

export const members = pgTable(
  "members",
  {
    ...id,
    full_name: varchar({ length: 255 }),
    username: username().notNull().unique("members_username_unique"),
    password_hash: text(),
    avatar: text(), // base64
    organization_id: uuid()
      .references(() => organizations.id)
      .notNull(),
    type: memberType().notNull().default("member"),
    ...timestamps,
  },
  (table) => [
    check("members_username_lowercase", sql`${table.username} = lower(${table.username})`),
    check("members_username_not_blank", sql`${table.username} ~ '[^[:space:]]'`),
    uniqueIndex("members_organization_primary_admin_unique")
      .on(table.organization_id)
      .where(sql`${table.type} = 'primary_admin'`),
  ],
)
