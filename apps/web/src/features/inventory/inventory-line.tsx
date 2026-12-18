import type { InventoryRow, SheetRow } from "@drilling/contracts/inventory"
import { DropdownMenu, MenuItem } from "@drilling/ui/components/dropdown-menu"
import { TableCell, TableHead, TableRow } from "@drilling/ui/components/table"
import { Ellipsis, Pencil, Trash2 } from "lucide-react"

import { NewEntry } from "./new-entry"

export type RowAction = { row: InventoryRow; mode: "edit" | "remove" }

export function InventoryLine({
  row,
  wellName,
  number,
  onAction,
  disabled,
}: {
  row: SheetRow
  wellName?: string
  number: number
  onAction: (action: RowAction) => void
  disabled: boolean
}) {
  return (
    <TableRow className="group">
      <TableCell className="text-muted-foreground border-r">{number}</TableCell>
      <TableHead
        scope="row"
        className="sticky left-0 z-1 bg-card text-left group-hover:bg-background print:static"
      >
        {row.product_name}
      </TableHead>
      <TableCell>{row.package_label ?? "—"}</TableCell>
      <TableCell>{row.unit_price ?? "—"}</TableCell>
      <TableCell className="border-x">{row.initial_stock}</TableCell>
      <TableCell className="bg-amber-100/70">{row.daily_received ?? "—"}</TableCell>
      <TableCell className="bg-amber-100/70">{row.daily_used ?? "—"}</TableCell>
      <TableCell className="border-r bg-amber-100/70">{row.daily_returned ?? "—"}</TableCell>
      <TableCell className="border-r">{row.section_used ?? "—"}</TableCell>
      <TableCell>{row.monthly_received ?? "—"}</TableCell>
      <TableCell className="border-r">{row.monthly_used ?? "—"}</TableCell>
      <TableCell>{row.cumulative_received}</TableCell>
      <TableCell>{row.cumulative_used}</TableCell>
      <TableCell className="border-r">{row.cumulative_returned}</TableCell>
      <TableCell className="border-r font-medium">{row.final_stock}</TableCell>
      <TableCell className="border-r">{row.daily_cost ?? "—"}</TableCell>
      <TableCell className="sticky right-0 w-18 min-w-18 bg-card px-1 group-hover:bg-background print:hidden">
        {row.id === null ? (
          <NewEntry
            well={{ id: row.well_id, name: wellName ?? "" }}
            day={row.operational_date}
            carried={row}
            disabled={disabled}
          />
        ) : (
          <DropdownMenu
            label={`Actions for ${row.product_name}`}
            className="inline-flex h-8 w-15 items-center justify-center rounded-md hover:bg-muted"
            trigger={<Ellipsis size={18} />}
          >
            <MenuItem disabled={disabled} onClick={() => onAction({ mode: "edit", row })}>
              <Pencil size={16} /> Edit row
            </MenuItem>
            <MenuItem disabled={disabled} onClick={() => onAction({ mode: "remove", row })}>
              <Trash2 size={16} className="text-destructive" /> Remove row
            </MenuItem>
          </DropdownMenu>
        )}
      </TableCell>
    </TableRow>
  )
}
