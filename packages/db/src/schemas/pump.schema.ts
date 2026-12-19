import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { deleted, id, timestamps } from "./shared/columns.schema"
import { wells } from "./well.schema"

const common = () => ({ ...id, ...timestamps, ...deleted, version: integer().notNull().default(1) })

export const mudPumps = pgTable(
  "mud_pumps",
  {
    ...common(),
    well_id: uuid()
      .notNull()
      .references(() => wells.id),
    name: text().notNull(),
    manufacturer: text(),
    model: text(),
    stroke_length_value: doublePrecision().notNull(),
    stroke_length_unit: text().notNull(),
    stroke_length_canonical: doublePrecision().notNull(),
    maximum_spm: doublePrecision(),
    rated_power_value: doublePrecision(),
    rated_power_unit: text(),
    rated_power_canonical: doublePrecision(),
    rated_pressure_value: doublePrecision(),
    rated_pressure_unit: text(),
    rated_pressure_canonical: doublePrecision(),
  },
  (t) => [
    index("mud_pumps_well").on(t.well_id),
    check(
      "pump_identity",
      sql`(deleted_at is null) = (deleted_by is null) and version > 0 and btrim(name) <> ''`,
    ),
    check(
      "pump_stroke",
      sql`stroke_length_value > 0 and stroke_length_value < 'Infinity' and stroke_length_canonical > 0 and stroke_length_canonical < 'Infinity' and stroke_length_unit in ('in','mm')`,
    ),
    check("pump_maximum", sql`maximum_spm > 0 and maximum_spm < 'Infinity'`),
    check(
      "pump_power",
      sql`num_nonnulls(rated_power_value,rated_power_unit,rated_power_canonical) in (0,3) and rated_power_value > 0 and rated_power_value < 'Infinity' and rated_power_canonical > 0 and rated_power_canonical < 'Infinity' and rated_power_unit in ('hp','kW')`,
    ),
    check(
      "pump_pressure",
      sql`num_nonnulls(rated_pressure_value,rated_pressure_unit,rated_pressure_canonical) in (0,3) and rated_pressure_value > 0 and rated_pressure_value < 'Infinity' and rated_pressure_canonical > 0 and rated_pressure_canonical < 'Infinity' and rated_pressure_unit in ('psi','kPa','bar','MPa')`,
    ),
  ],
)

const parent = () =>
  uuid()
    .notNull()
    .references(() => mudPumps.id)
export const pumpConfigurations = pgTable(
  "pump_configurations",
  {
    ...common(),
    pump_id: parent(),
    effective_date: date().notNull(),
    liner_size_value: doublePrecision().notNull(),
    liner_size_unit: text().notNull(),
    liner_size_canonical: doublePrecision().notNull(),
    efficiency_value: doublePrecision().notNull(),
    efficiency_unit: text().notNull(),
    efficiency_ratio: doublePrecision().notNull(),
  },
  (t) => [
    uniqueIndex("pump_configuration_date")
      .on(t.pump_id, t.effective_date)
      .where(sql`${t.deleted_at} is null`),
    index("pump_configuration_parent").on(t.pump_id),
    check(
      "pump_liner",
      sql`(deleted_at is null) = (deleted_by is null) and version > 0 and liner_size_value > 0 and liner_size_value < 'Infinity' and liner_size_canonical > 0 and liner_size_canonical < 'Infinity' and liner_size_unit in ('in','mm')`,
    ),
    check(
      "pump_efficiency",
      sql`efficiency_ratio > 0 and efficiency_ratio <= 1 and efficiency_value > 0 and efficiency_value <= 100 and efficiency_unit = '%' and efficiency_ratio = efficiency_value / 100::double precision`,
    ),
  ],
)

export const pumpOperations = pgTable(
  "pump_daily_operations",
  {
    ...common(),
    pump_id: parent(),
    operational_date: date().notNull(),
    is_active: boolean().notNull(),
    spm: doublePrecision().notNull(),
  },
  (t) => [
    uniqueIndex("pump_operation_date")
      .on(t.pump_id, t.operational_date)
      .where(sql`${t.deleted_at} is null`),
    index("pump_operation_parent").on(t.pump_id, t.operational_date),
    check(
      "pump_speed",
      sql`(deleted_at is null) = (deleted_by is null) and version > 0 and ((is_active and spm > 0) or (not is_active and spm = 0)) and spm < 'Infinity'`,
    ),
  ],
)
