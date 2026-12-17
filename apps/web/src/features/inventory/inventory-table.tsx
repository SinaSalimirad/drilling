import type { ReactNode } from "react"
import { InventoryLine } from "./inventory-line"
import type { InventoryRow } from "./preview"
import "./inventory.css"

type InventoryTableProps = {
  rows: readonly InventoryRow[]
  emptyMessage: ReactNode
  onSave: (row: InventoryRow) => void
}

export function InventoryTable({ rows, emptyMessage, onSave }: InventoryTableProps) {
  return (
    <div className="inventory-sheet panel overflow-auto">
      <table aria-label="Material inventory" className="w-full text-center tabular-nums">
        <thead>
          <tr>
            <th rowSpan={2} scope="col">
              No.
            </th>
            <th rowSpan={2} scope="col" className="product">
              Product name
            </th>
            <th rowSpan={2} scope="col">
              Package
            </th>
            <th rowSpan={2} scope="col">
              Unit price
            </th>
            <th rowSpan={2} scope="col" className="group-start">
              Initial stock
            </th>
            <th colSpan={3} scope="colgroup" className="group-start">
              Daily
            </th>
            <th rowSpan={2} scope="col" className="group-start">
              Section used
            </th>
            <th colSpan={2} scope="colgroup" className="group-start">
              Monthly
            </th>
            <th colSpan={3} scope="colgroup" className="group-start">
              Cumulative
            </th>
            <th rowSpan={2} scope="col" className="group-start">
              Final stock
            </th>
            <th rowSpan={2} scope="col" className="group-start">
              Daily cost
            </th>

            <th rowSpan={2} scope="col" className="group-start actions print:hidden">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
          <tr>
            <th scope="col" className="group-start" title="Received">
              Rec.
            </th>
            <th scope="col">Used</th>
            <th scope="col">Return</th>
            <th scope="col" className="group-start" title="Received">
              Rec.
            </th>
            <th scope="col">Used</th>
            <th scope="col" className="group-start" title="Received">
              Rec.
            </th>
            <th scope="col">Used</th>
            <th scope="col">Return</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={17} className="text-muted-foreground">
                <div className="sticky left-0 grid min-h-24 max-w-[calc(100cqw-20px)] justify-items-center content-center gap-2 whitespace-normal">
                  {emptyMessage}
                </div>
              </td>
            </tr>
          )}
          {rows.map((row, index) => (
            <InventoryLine key={row.id} number={index + 1} row={row} onSave={onSave} />
          ))}
        </tbody>
      </table>
    </div>
  )
}
