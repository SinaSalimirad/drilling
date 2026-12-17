import {
  inventoryRecordSchema,
  inventoryRowSchema,
  type MovementChanges,
  type Movements,
  movementsSchema,
} from "@drilling/contracts/inventory"

export function mergeMovements(current: Movements, changes: MovementChanges): Movements {
  return movementsSchema.parse({
    initial: changes.initial ?? current.initial,
    received: changes.received ?? current.received,
    used: changes.used ?? current.used,
    returned: changes.returned ?? current.returned,
  })
}

export function unchanged(current: Movements, next: Movements) {
  return (
    current.initial === next.initial &&
    current.received === next.received &&
    current.used === next.used &&
    current.returned === next.returned
  )
}

// Multiply decimal text by an integer without passing the price through a float.
export function packageCost(price: string | null, count: number) {
  if (price === null) return null
  const [whole, fraction = ""] = price.split(".")
  const amount = BigInt(whole + fraction) * BigInt(count)
  if (!fraction.length) return amount.toString()
  const digits = amount.toString().padStart(fraction.length + 1, "0")
  return `${digits.slice(0, -fraction.length)}.${digits.slice(-fraction.length)}`
}

export function presentInventoryRow(source: unknown) {
  const row = inventoryRecordSchema.parse(source)
  return inventoryRowSchema.parse({
    ...row,
    package_label: `${row.size} ${row.unit}`,
    daily_cost: row.unit === "equipment" ? null : packageCost(row.unit_price, row.daily_used),
  })
}
