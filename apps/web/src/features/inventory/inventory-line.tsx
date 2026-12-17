import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { DropdownMenu, MenuItem } from "@drilling/ui/components/dropdown-menu"
import { TableCell, TableHead, TableRow } from "@drilling/ui/components/table"
import { cn } from "@drilling/ui/lib/utils"
import { Check, Ellipsis, Pencil, Trash2, X } from "lucide-react"
import { useId, useRef, useState } from "react"
import { type InventoryRow, type Movements, updatePreviewRow } from "./preview"

function money(value: number | null) {
  return value === null ? "—" : value.toLocaleString("en-US")
}

const labels = {
  initial_stock: "Initial stock",
  daily_received: "Daily received",
  daily_used: "Daily used",
  daily_returned: "Daily returned",
}

export function InventoryLine({
  row,
  number,
  onSave,
}: {
  row: InventoryRow
  number: number
  onSave: (row: InventoryRow) => void
}) {
  const [action, setAction] = useState<"edit" | "remove" | null>(null)
  const editing = action === "edit"
  const formId = useId()
  const line = useRef<HTMLTableRowElement>(null)

  function startEditing() {
    setAction("edit")
    requestAnimationFrame(() => line.current?.querySelector("input")?.focus())
  }
  function finishEditing() {
    setAction(null)
    requestAnimationFrame(() =>
      line.current?.querySelector("button")?.focus({ preventScroll: true }),
    )
  }

  function movementCell(field: keyof Movements, className: string) {
    return (
      <TableCell
        className={cn(
          className,
          editing &&
            "relative [@media_screen]:bg-accent [@media_screen]:has-[:focus:valid]:bg-primary/25 [@media_screen]:has-invalid:bg-error-surface",
        )}
      >
        <span className={editing ? "invisible print:visible" : undefined}>{row[field]}</span>
        {editing && (
          <input
            className="absolute inset-0 size-full [appearance:textfield] border-0 bg-transparent text-center outline-none! print:hidden [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            form={formId}
            name={field}
            type="number"
            aria-label={`${labels[field]} for ${row.product_name}`}
            defaultValue={row[field]}
            required
            min={0}
            max={2147483647}
            step={1}
            inputMode="numeric"
            onFocus={(event) => event.currentTarget.select()}
          />
        )}
      </TableCell>
    )
  }

  return (
    <TableRow
      className="group [&>td]:py-0"
      ref={line}
      onKeyDown={(event) => {
        if (editing && event.key === "Escape") {
          event.stopPropagation()
          finishEditing()
        }
      }}
    >
      <TableCell className="text-muted-foreground border-r">{number}</TableCell>
      <TableHead
        scope="row"
        className="sticky left-0 z-1 bg-card text-left group-hover:bg-background print:static"
      >
        {row.product_name}
      </TableHead>
      <TableCell>{row.package_label ?? "—"}</TableCell>
      <TableCell>{money(row.unit_price)}</TableCell>
      {movementCell("initial_stock", "border-x")}
      {movementCell("daily_received", "bg-amber-100/70")}
      {movementCell("daily_used", "bg-amber-100/70")}
      {movementCell("daily_returned", "border-r bg-amber-100/70")}
      <TableCell className="border-r">{row.section_used}</TableCell>
      <TableCell>{row.monthly_received}</TableCell>
      <TableCell className="border-r">{row.monthly_used}</TableCell>
      <TableCell>{row.cumulative_received}</TableCell>
      <TableCell>{row.cumulative_used}</TableCell>
      <TableCell className="border-r">{row.cumulative_returned}</TableCell>
      <TableCell className="border-r font-medium">{row.final_stock}</TableCell>
      <TableCell className="border-r">{money(row.daily_cost)}</TableCell>
      <TableCell className="sticky right-0 w-18 min-w-18 bg-card px-1 group-hover:bg-background print:hidden">
        {editing ? (
          <form
            id={formId}
            className="flex items-center justify-center gap-1"
            onSubmit={(event) => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              onSave(
                updatePreviewRow(row, {
                  initial_stock: Number(data.get("initial_stock")),
                  daily_received: Number(data.get("daily_received")),
                  daily_used: Number(data.get("daily_used")),
                  daily_returned: Number(data.get("daily_returned")),
                }),
              )
              finishEditing()
            }}
          >
            <Button
              type="submit"
              className="size-7 bg-success-surface text-success hover:bg-success/15"
              title="Apply changes (Enter)"
              aria-label={`Apply changes to ${row.product_name}`}
            >
              <Check size={17} />
            </Button>
            <Button
              type="button"
              className="size-7 text-destructive hover:bg-error-surface"
              title="Cancel changes (Esc)"
              aria-label={`Cancel changes to ${row.product_name}`}
              onClick={finishEditing}
            >
              <X size={17} />
            </Button>
          </form>
        ) : (
          <DropdownMenu
            label={`Actions for ${row.product_name}`}
            className="inline-flex h-8 w-15 items-center justify-center rounded-md hover:bg-muted"
            trigger={<Ellipsis size={18} />}
          >
            <MenuItem onClick={startEditing}>
              <Pencil size={16} /> Edit row
            </MenuItem>
            <div className="my-1 border-t" />
            <MenuItem onClick={() => setAction("remove")}>
              <span className="flex items-center gap-2 text-destructive">
                <Trash2 size={16} /> Remove row
              </span>
            </MenuItem>
          </DropdownMenu>
        )}
        {action === "remove" && (
          <Dialog title="Remove inventory row" onClose={() => setAction(null)}>
            <p>Remove {row.product_name} from this day's inventory?</p>
            <p className="my-4 text-muted-foreground text-xs">
              Removing rows is disabled in this preview.
            </p>
            <div className="flex justify-end gap-2">
              <Button className="border px-3" onClick={() => setAction(null)}>
                Cancel
              </Button>
              <Button disabled className="bg-destructive px-3 text-destructive-foreground">
                Remove row
              </Button>
            </div>
          </Dialog>
        )}
      </TableCell>
    </TableRow>
  )
}
