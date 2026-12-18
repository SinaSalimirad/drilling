export const MD_UNIT = "ft"
declare const feet: unique symbol
export type Feet = number & { readonly [feet]: true }

function isMeasuredDepth(value: number): value is Feet {
  return Number.isFinite(value) && value >= 0
}

// Original and canonical units coincide for the first supported depth unit.
export function measuredDepthFeet(value: number, unit: typeof MD_UNIT): Feet {
  if (unit !== MD_UNIT || !isMeasuredDepth(value)) throw new RangeError("Invalid measured depth")
  return value
}
