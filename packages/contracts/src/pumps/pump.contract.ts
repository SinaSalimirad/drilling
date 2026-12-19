import { isCompatible, type Quantity } from "@drilling/units"
import { z } from "zod"
import { versionInfo, writeGuardSchema } from "../editing.contract"
import { pageInfo } from "../page.contract"

export { pageQuery } from "../page.contract"

const id = z.uuid().toLowerCase()
const date = z.iso.date().refine((day) => !day.startsWith("0000-"))
const positive = z.number().positive()
const speed = z.number().nonnegative()
const name = z
  .string()
  .trim()
  .min(1)
  .refine((v) => !v.includes("\0"))
const version = z.int32().positive()
const measurement = (key: Quantity) =>
  z.strictObject({
    value: positive,
    unit: z.string().refine((u) => isCompatible(key, u), "Incompatible unit"),
  })
const spec = z.strictObject({
  entity: z.literal("mud_pump"),
  name,
  manufacturer: name.nullable(),
  model: name.nullable(),
  stroke_length: measurement("stroke_length"),
  maximum_spm: positive.nullable(),
  rated_power: measurement("power").nullable(),
  rated_pressure: measurement("pressure").nullable(),
})
const configuration = z.strictObject({
  entity: z.literal("pump_configuration"),
  pump_id: id,
  effective_date: date,
  liner_size: measurement("diameter"),
  efficiency_percent: positive.max(100),
})
const operation = z
  .strictObject({
    entity: z.literal("pump_operation"),
    pump_id: id,
    operational_date: date,
    is_active: z.boolean(),
    spm: speed,
  })
  .refine((r) => (r.is_active ? r.spm > 0 : r.spm === 0), {
    path: ["spm"],
    message: "Enter positive SPM for an active pump or zero for an inactive pump.",
  })
export const pumpInput = z.discriminatedUnion("entity", [spec, configuration, operation])
export type PumpInput = z.infer<typeof pumpInput>
const metadata = { id, well_id: id, version, deleted: z.boolean() }
export const pumpSchema = spec.extend({
  ...metadata,
  stroke_length_canonical: positive,
  rated_power_canonical: positive.nullable(),
  rated_pressure_canonical: positive.nullable(),
})
export const configurationSchema = configuration.extend({
  ...metadata,
  liner_size_canonical: positive,
  efficiency_ratio: positive.max(1),
})
export const operationSchema = operation.safeExtend(metadata)
export const snapshotSchema = z.discriminatedUnion("entity", [
  pumpSchema,
  configurationSchema,
  operationSchema,
])
export type Snapshot = z.infer<typeof snapshotSchema>
export type Pump = z.infer<typeof pumpSchema>
export type Configuration = z.infer<typeof configurationSchema>
export type DailyOperation = z.infer<typeof operationSchema>
export const wellParams = z.strictObject({ well_id: id })
export const targetSchema = z.strictObject({
  entity: z.enum(["mud_pump", "pump_configuration", "pump_operation"]),
  entity_id: id,
})
export const itemParams = wellParams.extend(targetSchema.shape)
export type Target = z.infer<typeof targetSchema>
export const summaryQuery = z.strictObject({
  operational_date: date,
  recorded_as_of: z.iso
    .datetime({ offset: true })
    .refine((v) => !v.startsWith("0000-") && !/\.\d{7}/.test(v) && Number.isFinite(Date.parse(v)))
    .optional(),
})
export type SummaryQuery = z.infer<typeof summaryQuery>
export const pumpHistory = z.strictObject({
  ...pageInfo,
  data: z.array(z.strictObject({ ...versionInfo, snapshot: snapshotSchema })),
})

const edit = writeGuardSchema.extend(targetSchema.shape)
export const changeSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), input: pumpInput }),
  edit.extend({ action: z.literal("update"), input: pumpInput }),
  edit.extend({ action: z.literal("delete") }),
  edit.extend({ action: z.literal("restore"), version_id: id }),
])
export type Change = z.infer<typeof changeSchema>
const token = z.string().regex(/^[0-9a-f]{64}$/)
export const confirmationSchema = z.strictObject({
  change: changeSchema,
  proposed_id: id,
  token,
  scope: z.enum(["source", "all"]),
})
export type Confirmation = z.infer<typeof confirmationSchema>
const calculationSchema = z.strictObject({
  displacement: z
    .strictObject({
      theoretical_bbl_per_stroke: positive,
      actual_bbl_per_stroke: positive,
      actual_us_gal_per_stroke: positive,
    })
    .nullable(),
  flow: z.strictObject({ bbl_per_min: speed, us_gal_per_min: speed }).nullable(),
  calculation_error: z.boolean(),
})
export const impactSchema = z.strictObject({
  calculation: calculationSchema.nullable(),
  token,
  changed: z.boolean(),
  proposed: snapshotSchema,
  above_maximum_dates: z.array(date),
  affected: z.array(
    z.strictObject({
      operation_id: id,
      operational_date: date,
      version,
      before_date: date.nullable(),
      after_date: date.nullable(),
      before_displacement: positive.nullable(),
      after_displacement: positive.nullable(),
      before_flow: speed.nullable(),
      after_flow: speed.nullable(),
    }),
  ),
})
export type Impact = z.infer<typeof impactSchema>
const row = z.strictObject({
  pump: pumpSchema,
  configuration: configurationSchema.nullable(),
  operation: operationSchema.nullable(),
  missing_configuration: z.boolean(),
  above_maximum_spm: z.boolean(),
  ...calculationSchema.shape,
})
export const summarySchema = z.strictObject({
  well_id: id,
  operational_date: date,
  recorded_as_of: z.string().nullable(),
  rows: z.array(row),
  configurations: z.array(configurationSchema),
  deleted: z.array(snapshotSchema),
  active_count: z.int().nonnegative().nullable(),
  count_date: date.nullable(),
  count_sources: z.array(z.strictObject({ id, version })),
  total_us_gal_per_min: speed.nullable(),
  incomplete: z.boolean(),
})
export type Summary = z.infer<typeof summarySchema>
