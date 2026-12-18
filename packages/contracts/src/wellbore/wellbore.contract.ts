import { WELLBORE_STATUSES } from "@drilling/constants/wellbore"
import { DEPTH_UNITS, MD_UNIT, toCanonical } from "@drilling/units"
import { z } from "zod"
import { versionInfo, writeGuardSchema } from "../editing.contract"
import { pageInfo, pageQuery } from "../page.contract"

export { MD_UNIT, pageQuery, WELLBORE_STATUSES }

const name = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .refine((value) => !value.includes("\0"))
const depth = z.number().finite().nonnegative()
const measurement = z.strictObject({ value: depth, unit: z.enum(DEPTH_UNITS) })
function canonicalDepth({ value, unit }: z.infer<typeof measurement>) {
  try {
    return toCanonical("depth", value, unit)
  } catch {
    return null
  }
}
const kickoff = measurement.refine(
  (input) => canonicalDepth(input) !== null,
  "Kickoff depth exceeds the supported range.",
)
const metadata = z.strictObject({ name, status: z.enum(WELLBORE_STATUSES) })
const main = metadata.extend({ parent_wellbore_id: z.null(), kickoff_md: z.null() })
const branch = metadata.extend({ parent_wellbore_id: z.uuid(), kickoff_md: kickoff })
export const createWellboreSchema = z.union([main, branch])
export type CreateWellbore = z.infer<typeof createWellboreSchema>

export const wellParams = z.strictObject({ well_id: z.uuid() })
export const wellboreParams = wellParams.extend({ wellbore_id: z.uuid() })
export const wellboreQuery = pageQuery.extend({
  recorded_as_of: z.iso
    .datetime({ offset: true })
    .refine(
      (value) =>
        !value.startsWith("0000-") && !/\.\d{7}/.test(value) && Number.isFinite(Date.parse(value)),
      "Use a timestamp with up to six fractional digits.",
    )
    .optional(),
})
export const renameSchema = writeGuardSchema.extend({ name })
export const restoreSchema = writeGuardSchema.extend({ version_id: z.uuid() })
export type Rename = z.infer<typeof renameSchema>
export type Restore = z.infer<typeof restoreSchema>

const identity = { id: z.uuid(), well_id: z.uuid(), version: z.int32().positive() }
export const wellboreSchema = z.union([
  main.extend({
    ...identity,
    kickoff_md_ft: z.null(),
    parent_extent_check: z.literal("not_applicable"),
  }),
  branch
    .extend({ ...identity, kickoff_md_ft: depth, parent_extent_check: z.literal("unverified") })
    .refine(
      (b) => canonicalDepth(b.kickoff_md) === b.kickoff_md_ft && b.parent_wellbore_id !== b.id,
    ),
])
export type Wellbore = z.infer<typeof wellboreSchema>
export const wellborePageSchema = z.strictObject({ ...pageInfo, data: z.array(wellboreSchema) })
export const wellboreHistorySchema = z.strictObject({
  ...pageInfo,
  data: z.array(z.strictObject({ ...versionInfo, snapshot: wellboreSchema })),
})
