import { sql } from "drizzle-orm"
import type { Transaction } from "../client"
import { inventories } from "../schemas/inventory.schema"

// The caller serializes mutations on the well before changing its movements.
// Check all dates, including dates after the row being changed or removed.
export async function inspectStock(tx: Transaction, wellId: string, projectProductId: string) {
  const result = await tx.execute<{ late_initial: boolean; negative_balance: boolean }>(sql`
    WITH balances AS (
      SELECT initial,
             row_number() OVER (ORDER BY operational_date) AS day_number,
             sum(initial::bigint + received - used - returned)
               OVER (ORDER BY operational_date ROWS UNBOUNDED PRECEDING) AS balance
      FROM ${inventories}
      WHERE well_id = ${wellId} AND project_product_id = ${projectProductId}
        AND deleted_at IS NULL
    )
    SELECT EXISTS (SELECT FROM balances WHERE day_number > 1 AND initial <> 0) AS late_initial,
           EXISTS (SELECT FROM balances WHERE balance < 0) AS negative_balance
  `)
  return result.rows[0]
}
