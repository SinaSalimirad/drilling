import { toCanonical } from "./convert"
import type { DEPTH_UNITS } from "./registry"

export { MD_UNIT } from "./registry"
export type DepthUnit = (typeof DEPTH_UNITS)[number]
declare const feet: unique symbol
export type Feet = number & { readonly [feet]: true }

function isMeasuredDepth(value: number): value is Feet {
  return Number.isFinite(value) && value >= 0
}

export function measuredDepthFeet(value: number, unit: DepthUnit): Feet {
  const feet = toCanonical("depth", value, unit)
  if (!isMeasuredDepth(feet)) throw new RangeError("Invalid measured depth")
  return feet
}
