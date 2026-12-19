const cubicInchesPerBarrel = 9702
const gallonsPerBarrel = 42

function positive(value: number) {
  if (!Number.isFinite(value) || value <= 0)
    throw new RangeError("Invalid pump dimension or displacement")
  return value
}
function nonnegative(value: number) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError("Invalid pump speed or flow")
  return value
}

export function theoreticalBblPerStroke(linerIn: number, strokeIn: number): number {
  return positive(
    (3 * Math.PI * positive(linerIn) ** 2 * positive(strokeIn)) / (4 * cubicInchesPerBarrel),
  )
}

export function triplexDisplacement(linerIn: number, strokeIn: number, efficiencyRatio: number) {
  if (positive(efficiencyRatio) > 1) throw new RangeError("Efficiency exceeds one")
  const theoretical_bbl_per_stroke = theoreticalBblPerStroke(linerIn, strokeIn)
  const actual_bbl_per_stroke = positive(theoretical_bbl_per_stroke * efficiencyRatio)
  return {
    theoretical_bbl_per_stroke,
    actual_bbl_per_stroke,
    actual_us_gal_per_stroke: positive(actual_bbl_per_stroke * gallonsPerBarrel),
  }
}

export function pumpFlow(actualBblPerStroke: number, spm: number) {
  const bbl_per_min = nonnegative(positive(actualBblPerStroke) * nonnegative(spm))
  return { bbl_per_min, us_gal_per_min: nonnegative(bbl_per_min * gallonsPerBarrel) }
}

export function totalUsGalPerMin(flows: readonly number[]): number {
  return flows.reduce((total, flow) => nonnegative(total + nonnegative(flow)), 0)
}
