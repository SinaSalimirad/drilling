// docs/modules/INVENTORY.md: all counts refer to the same well and project product,
// from its first movement through the selected operational date.
type StockTotals = {
  initial_stock: number
  cumulative_received: number
  cumulative_used: number
  cumulative_returned: number
}

function countOf(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError("Invalid inventory count")
  return BigInt(value)
}

type DailyCounts = {
  daily_received: number
  daily_used: number
  daily_returned: number
}

function balanceOf(balance: bigint) {
  if (balance < 0n || balance > BigInt(Number.MAX_SAFE_INTEGER))
    throw new RangeError("Invalid inventory balance")
  return Number(balance)
}

// Undo only today's flows to recover the opening balance. Initial stock on
// the first day is already part of that opening and must not be subtracted.
export function stockBalances(totals: StockTotals, daily: DailyCounts | null) {
  const balance =
    countOf(totals.initial_stock) +
    countOf(totals.cumulative_received) -
    countOf(totals.cumulative_used) -
    countOf(totals.cumulative_returned)
  const opening = daily
    ? balance -
      countOf(daily.daily_received) +
      countOf(daily.daily_used) +
      countOf(daily.daily_returned)
    : balance
  return { initial_stock: balanceOf(opening), final_stock: balanceOf(balance) }
}

// Multiply decimal text by an integer without passing the price through a float.
export function packageCost(price: string | null, count: number) {
  if (price === null) return null
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(price)) throw new RangeError("Invalid package price")
  const [whole, fraction = ""] = price.split(".")
  const amount = BigInt(whole + fraction) * countOf(count)
  if (!fraction.length) return amount.toString()
  const digits = amount.toString().padStart(fraction.length + 1, "0")
  return `${digits.slice(0, -fraction.length)}.${digits.slice(-fraction.length)}`
}
