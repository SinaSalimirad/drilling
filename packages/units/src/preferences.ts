import { type Preset, registry } from "./registry"
export const scopes = ["project", "well", "geometry", "pumps"] as const
export type Scope = (typeof scopes)[number]
export type Preferences = {
  mode: "base" | "inherited" | "partial" | "detached"
  units: Record<string, string>
  precision: Record<string, number>
}
export type Effective = Record<
  string,
  { unit: string; precision: number; unit_source: Scope; precision_source: Scope }
>
// Ratios are internal. All presets and custom display preferences use percent.
export function isDisplayUnit(key: string, unit: string) {
  return key !== "efficiency" || unit === "%"
}

export function quantities(scope: Scope) {
  if (scope === "pumps")
    return registry.filter((q) =>
      [
        "diameter",
        "pressure",
        "flow_rate",
        "power",
        "stroke_length",
        "displacement",
        "spm",
        "efficiency",
      ].includes(q.key),
    )
  return registry.filter((q) => scope !== "geometry" || q.group === "Geometry")
}
export function presetUnits(scope: Scope, preset: Preset) {
  return Object.fromEntries(quantities(scope).map((q) => [q.key, q.presets[preset]]))
}
export function defaults(scope: Scope): Preferences {
  if (scope !== "project") return { mode: "inherited", units: {}, precision: {} }
  return {
    mode: "base",
    units: presetUnits(scope, "oilfield"),
    precision: Object.fromEntries(registry.map((q) => [q.key, q.precision])),
  }
}
export function resolve(scope: Scope, own: Preferences, parent: Effective = {}): Effective {
  const result: Effective = {}
  for (const q of quantities(scope)) {
    const key = q.key
    const inherited = own.mode === "detached" || own.mode === "base" ? undefined : parent[key]
    result[key] = {
      unit: own.units[key] ?? inherited?.unit ?? q.presets.oilfield,
      precision: own.precision[key] ?? inherited?.precision ?? q.precision,
      unit_source: own.units[key] === undefined && inherited ? inherited.unit_source : scope,
      precision_source:
        own.precision[key] === undefined && inherited ? inherited.precision_source : scope,
    }
  }
  return result
}
export function complete(scope: Scope, effective: Effective): Preferences {
  const result: Preferences = {
    mode: scope === "project" ? "base" : "detached",
    units: {},
    precision: {},
  }
  for (const { key } of quantities(scope)) {
    result.units[key] = effective[key].unit
    result.precision[key] = effective[key].precision
  }
  return result
}
export function samePreferences(a: Preferences, b: Preferences) {
  return (
    a.mode === b.mode &&
    registry.every(
      ({ key }) => a.units[key] === b.units[key] && a.precision[key] === b.precision[key],
    )
  )
}
