import {
  defaults,
  type Effective,
  formatMeasurement,
  fromCanonical,
  resolve,
  toCanonical,
} from "@drilling/units"

const fallback = resolve("project", defaults("project"))
export function measurements(settings: Effective = fallback) {
  const depth = settings.depth.unit
  const diameter = settings.diameter.unit
  function input(key: "depth" | "diameter", value?: number) {
    return value === undefined ? "" : String(fromCanonical(key, value, settings[key].unit))
  }
  function canonical(key: "depth" | "diameter", value: string, original?: number) {
    if (original !== undefined && value === input(key, original)) return original
    return toCanonical(key, Number(value), settings[key].unit)
  }
  return {
    depth,
    diameter,
    input,
    canonical,
    md: (n: number) => formatMeasurement("depth", n, depth, settings.depth.precision),
    dia: (n: number) => formatMeasurement("diameter", n, diameter, settings.diameter.precision),
  }
}
