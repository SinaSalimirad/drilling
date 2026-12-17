import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { DropdownMenu, MenuItem } from "@drilling/ui/components/dropdown-menu"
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

  function cell(field: keyof Movements) {
    if (!editing) return row[field]
    return (
      <>
        <span className="hidden print:inline">{row[field]}</span>
        <input
          className="print:hidden"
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
      </>
    )
  }

  return (
    <tr
      ref={line}
      data-editing={editing || undefined}
      onKeyDown={(event) => {
        if (editing && event.key === "Escape") {
          event.stopPropagation()
          finishEditing()
        }
      }}
    >
      <td className="text-muted-foreground">{number}</td>
      <th scope="row" className="product">
        {row.product_name}
      </th>
      <td>{row.package_label ?? "—"}</td>
      <td>{money(row.unit_price)}</td>
      <td className="group-start">{cell("initial_stock")}</td>
      <td className="group-start bg-amber-100/70">{cell("daily_received")}</td>
      <td className="bg-amber-100/70">{cell("daily_used")}</td>
      <td>{cell("daily_returned")}</td>
      <td className="group-start">{row.section_used}</td>
      <td className="group-start">{row.monthly_received}</td>
      <td>{row.monthly_used}</td>
      <td className="group-start">{row.cumulative_received}</td>
      <td>{row.cumulative_used}</td>
      <td>{row.cumulative_returned}</td>
      <td className="group-start font-medium">{row.final_stock}</td>
      <td className="group-start">{money(row.daily_cost)}</td>
      <td className="group-start actions print:hidden">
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
            className="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted"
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
      </td>
    </tr>
  )
}
