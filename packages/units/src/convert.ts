import { definition, type Quantity } from "./registry"

function finite(value: number) {
  if (!Number.isFinite(value)) throw new RangeError("Non-finite measurement")
  return value
}
function required(key: Quantity, id: string) {
  const unit = definition(key, id)
  if (!unit) throw new RangeError("Unsupported unit for quantity")
  return unit
}
export function toCanonical(key: Quantity, value: number, from: string) {
  const { scale, offset } = required(key, from)
  return finite(finite(value) / scale + offset)
}
export function fromCanonical(key: Quantity, value: number, to: string) {
  const { scale, offset } = required(key, to)
  return finite((finite(value) - offset) * scale)
}
export function convert(key: Quantity, value: number, from: string, to: string) {
  if (from === to) {
    required(key, from)
    return finite(value)
  }
  return fromCanonical(key, toCanonical(key, value, from), to)
}
export const MAX_PRECISION = 6
export function formatMeasurement(
  key: Quantity,
  value: number | null | undefined,
  unit: string,
  digits: number,
) {
  if (value == null) return "—"
  if (!Number.isInteger(digits) || digits < 0 || digits > MAX_PRECISION)
    throw new RangeError("Invalid precision")
  const display = fromCanonical(key, value, unit)
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  }).format(display)
}
