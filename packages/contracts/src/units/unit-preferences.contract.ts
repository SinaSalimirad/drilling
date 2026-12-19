import {
  isCompatible,
  isDisplayUnit,
  MAX_PRECISION,
  quantities,
  type Scope,
  scopes,
} from "@drilling/units"
import { z } from "zod"
import { versionInfo } from "../editing.contract"
import { pageInfo, pageQuery } from "../page.contract"

export { pageQuery }

const scope = z.enum(scopes)
export const unitParams = z.strictObject({ scope, owner_id: z.uuid().toLowerCase() })
export type UnitParams = z.infer<typeof unitParams>
const key = z.string().refine((k) => quantities("project").some((q) => q.key === k))
const digits = z.int().min(0).max(MAX_PRECISION)
export const preferencesSchema = z
  .strictObject({
    mode: z.enum(["base", "inherited", "partial", "detached"]),
    units: z.record(key, z.string()),
    precision: z.record(key, digits),
  })
  .refine(
    (p) => Object.entries(p.units).every(([k, id]) => isCompatible(k, id)),
    "Incompatible unit.",
  )

export function validPreferences(scope: Scope, input: unknown) {
  const result = preferencesSchema.safeParse(input)
  if (!result.success) return false
  const { mode, units, precision } = result.data
  if ((scope === "project") !== (mode === "base")) return false
  const keys = quantities(scope).map((q) => q.key)
  const fields = [...Object.keys(units), ...Object.keys(precision)]
  if (fields.some((k) => !keys.some((key) => key === k))) return false
  if (!Object.entries(units).every(([key, unit]) => isDisplayUnit(key, unit))) return false
  if (mode === "inherited") return fields.length === 0
  if (mode === "partial") return fields.length > 0
  return keys.every((k) => units[k] !== undefined && precision[k] !== undefined)
}

const effective = z
  .record(
    key,
    z.strictObject({
      unit: z.string(),
      precision: digits,
      unit_source: scope,
      precision_source: scope,
    }),
  )
  .refine((map) => Object.entries(map).every(([key, v]) => isCompatible(key, v.unit)))
const version = z.int32().nonnegative()
const versions = z.strictObject({
  project: version,
  well: version,
  geometry: version,
  pumps: version,
})
export const settingsSchema = unitParams
  .extend({
    preferences: preferencesSchema,
    effective,
    parent: effective,
    versions,
  })
  .refine(
    (s) =>
      validPreferences(s.scope, s.preferences) &&
      quantities(s.scope).every(
        (q) => s.effective[q.key] && (s.scope === "project" || s.parent[q.key]),
      ),
  )
export type Settings = z.infer<typeof settingsSchema>
const guard = { lock_id: z.uuid(), expected_versions: versions }
export const saveSettingsSchema = z.strictObject({ ...guard, preferences: preferencesSchema })
export const restoreSettingsSchema = z.strictObject({ ...guard, version_id: z.uuid() })
export type SettingsWrite =
  z.infer<typeof saveSettingsSchema> | z.infer<typeof restoreSettingsSchema>
export const settingsSnapshot = unitParams.extend({
  version: version.positive(),
  preferences: preferencesSchema,
  effective,
})
export const settingsHistory = z.strictObject({
  ...pageInfo,
  data: z.array(z.strictObject({ ...versionInfo, snapshot: settingsSnapshot })),
})
