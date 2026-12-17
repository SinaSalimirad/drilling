import { Button } from "@drilling/ui/components/button"
import { InventoryTable } from "./inventory-table"
import { type InventoryRow, previewRows } from "./preview"

export type { InventoryRow }

export default function Inventory({
  hasPreview,
  reset,
  rows = previewRows,
  onChange,
}: {
  hasPreview: boolean
  reset: () => void
  rows?: InventoryRow[]
  onChange: (rows: InventoryRow[]) => void
}) {
  return (
    <InventoryTable
      rows={hasPreview ? rows : []}
      onSave={(updated) => onChange(rows.map((row) => (row.id === updated.id ? updated : row)))}
      emptyMessage={
        <>
          No example inventory for this well and date.
          <Button className="control" onClick={reset}>
            Return to example inventory
          </Button>
        </>
      }
    />
  )
}
