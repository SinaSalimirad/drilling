import type { SheetRow } from "@drilling/contracts/inventory"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@drilling/ui/components/table"
import type { ReactNode } from "react"
import { InventoryLine, type RowAction } from "./inventory-line"

type InventoryTableProps = {
  wellName?: string
  rows: readonly SheetRow[]
  emptyMessage: ReactNode
  onAction?: (action: RowAction) => void
  offset: number
  disabled: boolean
}

export function InventoryTable({
  rows,
  wellName,
  emptyMessage,
  onAction,
  offset,
  disabled,
}: InventoryTableProps) {
  return (
    <Table
      aria-label="Material inventory"
      containerClassName="min-h-48 overflow-auto rounded-[9px] border bg-card scroll-pt-21 scroll-pr-20 scroll-pb-1 scroll-pl-38 print:overflow-visible"
      className="border-separate border-spacing-0 text-center tabular-nums [&_:is(th,td)]:border-b print:text-[9px] print:[&_:is(th,td)]:h-auto print:[&_:is(th,td)]:whitespace-normal print:[&_:is(th,td)]:p-0.5"
    >
      <TableHeader className="sticky top-0 z-10 print:static [&_th]:text-center @max-[1260px]:[&_th[rowspan]]:whitespace-normal">
        <TableRow className="bg-card hover:bg-card">
          <TableHead rowSpan={2} scope="col" className="border-r">
            No.
          </TableHead>
          <TableHead
            rowSpan={2}
            scope="col"
            className="sticky left-0 bg-card text-left! print:static"
          >
            Product name
          </TableHead>
          <TableHead rowSpan={2} scope="col">
            Package
          </TableHead>
          <TableHead rowSpan={2} scope="col">
            Unit price
          </TableHead>
          <TableHead rowSpan={2} scope="col" className="border-x">
            Initial stock
          </TableHead>
          <TableHead colSpan={3} scope="colgroup" className="border-r">
            Daily
          </TableHead>
          <TableHead rowSpan={2} scope="col" className="border-r">
            Section used
          </TableHead>
          <TableHead colSpan={2} scope="colgroup" className="border-r">
            Monthly
          </TableHead>
          <TableHead colSpan={3} scope="colgroup" className="border-r">
            Cumulative
          </TableHead>
          <TableHead rowSpan={2} scope="col" className="border-r">
            Final stock
          </TableHead>
          <TableHead rowSpan={2} scope="col" className="border-r">
            Daily cost
          </TableHead>

          <TableHead
            rowSpan={2}
            scope="col"
            className="sticky right-0 w-18 min-w-18 bg-card print:hidden"
          >
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
        <TableRow className="bg-card hover:bg-card [&>th]:min-w-13 print:[&>th]:min-w-0">
          <TableHead scope="col" className="bg-amber-100/70" title="Received">
            Rec.
          </TableHead>
          <TableHead scope="col" className="bg-amber-100/70">
            Used
          </TableHead>
          <TableHead scope="col" className="border-r bg-amber-100/70">
            Return
          </TableHead>
          <TableHead scope="col" title="Received">
            Rec.
          </TableHead>
          <TableHead scope="col" className="border-r">
            Used
          </TableHead>
          <TableHead scope="col" title="Received">
            Rec.
          </TableHead>
          <TableHead scope="col">Used</TableHead>
          <TableHead scope="col" className="border-r">
            Return
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 && (
          <TableRow>
            <TableCell colSpan={17} className="text-muted-foreground">
              <div className="sticky left-0 grid min-h-72 max-w-[calc(100cqw-20px)] justify-items-center content-center gap-2 whitespace-normal">
                {emptyMessage}
              </div>
            </TableCell>
          </TableRow>
        )}
        {onAction &&
          rows.map((row, index) => (
            <InventoryLine
              key={row.project_product_id}
              wellName={wellName}
              number={offset + index + 1}
              row={row}
              onAction={onAction}
              disabled={disabled}
            />
          ))}
      </TableBody>
    </Table>
  )
}
