import { packageCost, stockBalances } from "@drilling/calculations/inventory"
import {
  carriedRecordSchema,
  carriedRowSchema,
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

const inventoryInputs = inventoryRecordSchema.omit({ final_stock: true })

const carriedInputs = carriedRecordSchema.omit({ final_stock: true })
const sheetInputs = inventoryInputs.or(carriedInputs)

export function presentInventoryRow(source: unknown) {
  const row = sheetInputs.parse(source)
  const package_label = `${row.size} ${row.unit}`
  if (row.id === null) {
    return carriedRowSchema.parse({
      ...row,
      ...stockBalances(row, null),
      package_label,
      daily_cost: null,
    })
  }
  return inventoryRowSchema.parse({
    ...row,
    ...stockBalances(row, row),
    package_label,
    daily_cost: row.unit === "equipment" ? null : packageCost(row.unit_price, row.daily_used),
  })
}
