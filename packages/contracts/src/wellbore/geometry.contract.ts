import { DEPTH_UNITS, isCompatible, toCanonical } from "@drilling/units"
import { z } from "zod"
import { versionInfo, writeGuardSchema } from "../editing.contract"
import { pageInfo } from "../page.contract"
import { wellboreParams, wellboreQuery } from "./wellbore.contract"

const id = z.uuid().toLowerCase()
const depth = z.number().nonnegative()
const md = z.strictObject({ value: depth, unit: z.enum(DEPTH_UNITS) })
const positive = z.number().positive()
const diameter = z.strictObject({
  value: positive,
  unit: z.string().refine((u) => isCompatible("diameter", u)),
})
const layer = z.enum(["Actual", "Planned"])
export const componentKinds = [
  "Hole section",
  "Open hole",
  "Casing",
  "Liner",
  "Tubing",
  "Restriction",
] as const
export function tubular(kind: (typeof componentKinds)[number]) {
  return kind === "Tubing" || kind === "Casing" || kind === "Liner"
}
export function diameterLabel(kind: (typeof componentKinds)[number]) {
  return tubular(kind)
    ? "Outside diameter"
    : kind === "Restriction"
      ? "Clear opening diameter"
      : "Hole diameter"
}
const fields = z.strictObject({
  layer,
  kind: z.enum(componentKinds),
  name: z
    .string()
    .trim()
    .min(1)
    .refine((v) => !v.includes("\0"))
    .nullable(),
  top_md: md,
  bottom_md: md,
  diameter,
  inside_diameter: diameter.nullable(),
})
export const geometryInput = fields.superRefine((v, ctx) => {
  try {
    if (tubular(v.kind) !== (v.inside_diameter !== null))
      ctx.addIssue({
        code: "custom",
        message: "Only tubular components require an inside diameter.",
      })
    if (v.inside_diameter) {
      const inside = toCanonical("diameter", v.inside_diameter.value, v.inside_diameter.unit)
      if (inside <= 0 || inside >= toCanonical("diameter", v.diameter.value, v.diameter.unit))
        ctx.addIssue({
          code: "custom",
          message: "Inside diameter must be positive and smaller than outside diameter.",
        })
    }
    const top = toCanonical("depth", v.top_md.value, v.top_md.unit)
    const bottom = toCanonical("depth", v.bottom_md.value, v.bottom_md.unit)
    if (bottom <= top)
      ctx.addIssue({
        code: "custom",
        message: "Bottom MD must exceed top MD.",
        path: ["bottom_md"],
      })
    if (toCanonical("diameter", v.diameter.value, v.diameter.unit) <= 0)
      ctx.addIssue({ code: "custom", message: "Diameter must be positive." })
  } catch {
    ctx.addIssue({ code: "custom", message: "Measurement exceeds the supported range." })
  }
})
export type GeometryInput = z.infer<typeof geometryInput>
export const geometryRecord = geometryInput.safeExtend({
  id,
  well_id: id,
  wellbore_id: id,
  version: z.int32().positive(),
  deleted: z.boolean(),
  top_md_ft: depth,
  bottom_md_ft: positive,
  diameter_in: positive,
  inside_diameter_in: positive.nullable(),
})
export type GeometryRecord = z.infer<typeof geometryRecord>
export const geometryParams = wellboreParams.extend({ geometry_id: id })
export const geometryQuery = wellboreQuery.pick({ recorded_as_of: true }).extend({
  layer: layer.optional(),
  mode: z.enum(["owned", "resolved"]).optional(),
})
export type GeometryQuery = z.infer<typeof geometryQuery>
export const geometryResult = z.strictObject({
  wellbore_id: id,
  recorded_as_of: z.string().nullable(),
  owned: z.array(geometryRecord),
  deleted: z.array(geometryRecord),
  unresolved: z.array(geometryRecord),
  inherited: z.array(geometryRecord),
})
export const geometryHistory = z.strictObject({
  ...pageInfo,
  data: z.array(z.strictObject({ ...versionInfo, snapshot: geometryRecord })),
})
const existing = writeGuardSchema.extend({ geometry_id: id })
export const geometryChange = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), input: geometryInput }),
  existing.extend({ action: z.literal("update"), input: geometryInput }),
  existing.extend({ action: z.literal("delete") }),
  existing.extend({ action: z.literal("restore"), version_id: id }),
])
export type GeometryChange = z.infer<typeof geometryChange>
const token = z.string().regex(/^[0-9a-f]{64}$/)
export const geometryImpact = z.strictObject({
  proposed: geometryRecord,
  branch_unverified: z.boolean(),
  changed: z.boolean(),
  token,
})
export const geometryConfirmation = z.strictObject({
  change: geometryChange,
  proposed_id: id,
  token,
  scope: z.literal("source"),
})
export type GeometryConfirmation = z.infer<typeof geometryConfirmation>
