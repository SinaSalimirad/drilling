import { definition, type Effective, formatMeasurement, type Quantity } from "@drilling/units"
export function presentation(prefs: Effective | undefined) {
  function unit(key: Quantity) {
    return definition(key, prefs?.[key]?.unit ?? "")?.symbol
  }
  function display(key: Quantity, value: number | null | undefined) {
    const p = prefs?.[key]
    if (!p) return "—"
    try {
      return formatMeasurement(key, value, p.unit, p.precision)
    } catch (error) {
      if (error instanceof RangeError) return "Out of range"
      throw error
    }
  }
  return { unit, display }
}
