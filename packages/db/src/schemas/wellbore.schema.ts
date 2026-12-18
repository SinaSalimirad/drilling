import { WELLBORE_STATUSES } from "@drilling/constants/wellbore"
import { METRES_PER_FOOT } from "@drilling/units"
import { sql } from "drizzle-orm"
import {
  check,
  doublePrecision,
  foreignKey,
  integer,
  pgEnum,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { deleted, id, timestamps } from "./shared/columns.schema"
import { wells } from "./well.schema"

export const wellboreStatus = pgEnum("wellbore_status", WELLBORE_STATUSES)

// Migration 0003 also protects path immutability and parent ordering across rows.
export const wellbores = pgTable(
  "wellbores",
  {
    ...id,
    well_id: uuid()
      .notNull()
      .references(() => wells.id),
    parent_wellbore_id: uuid(),
    name: varchar({ length: 128 }).notNull(),
    status: wellboreStatus().notNull(),
    kickoff_md_value: doublePrecision(),
    kickoff_md_unit: text(),
    kickoff_md_ft: doublePrecision(),
    version: integer().notNull().default(1),
    ...deleted,
    ...timestamps,
  },
  (t) => [
    unique("wellbores_well_id_id_unique").on(t.well_id, t.id),
    foreignKey({
      name: "wellbores_parent_same_well_fk",
      columns: [t.well_id, t.parent_wellbore_id],
      foreignColumns: [t.well_id, t.id],
    }),
    uniqueIndex("wellbores_one_root").on(t.well_id).where(sql`${t.parent_wellbore_id} is null`),
    check("wellbores_name_present", sql`${t.name} ~ '[^[:space:]]'`),
    check("wellbores_version_positive", sql`${t.version} > 0`),
    check("wellbores_deletion_pair", sql`(${t.deleted_at} is null) = (${t.deleted_by} is null)`),
    check(
      "wellbores_branch",
      sql`
  (${t.parent_wellbore_id} is null and ${t.kickoff_md_value} is null and ${t.kickoff_md_unit} is null and ${t.kickoff_md_ft} is null)
  or (${t.parent_wellbore_id} is not null and ${t.parent_wellbore_id} <> ${t.id}
  and ${t.kickoff_md_value} is not null and ${t.kickoff_md_unit} is not null and ${t.kickoff_md_ft} is not null
  and ((${t.kickoff_md_unit} = 'ft' and ${t.kickoff_md_value} = ${t.kickoff_md_ft})
    or (${t.kickoff_md_unit} = 'm' and ${t.kickoff_md_value} / ${sql.raw(String(METRES_PER_FOOT))}::double precision = ${t.kickoff_md_ft}))
  and ${t.kickoff_md_ft} >= 0 and ${t.kickoff_md_ft} < 'Infinity'::double precision)`,
    ),
  ],
)
