import { useProject } from "../../lib/project-context"
import type { Movements } from "@drilling/contracts/inventory"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Boxes, ChevronLeft, ChevronRight, RefreshCw, TowerControl } from "lucide-react"
import { type ReactNode, useEffect, useRef, useState } from "react"
import {
  beginEdit,
  cancelEdit,
  type InventoryEdit,
  inventoryError,
  listInventory,
  listWells,
  saveEdit,
} from "./api"
import type { RowAction } from "./inventory-line"
import { InventoryTable } from "./inventory-table"
import { MovementForm } from "./movement-form"
import { NewEntry } from "./new-entry"
import { UnitPrices } from "./unit-prices"

export function InventoryScreen({
  day,
  dateControls,
  target,
}: {
  day: string
  dateControls: ReactNode
  target?: { projectId: string; wellId?: string; inventoryPage?: number }
}) {
  const { api, projectId } = useProject()
  const [wellPage, setWellPage] = useState(target?.inventoryPage ?? 1)
  const [chosen, setChosen] = useState(target?.inventoryPage ? (target.wellId ?? "") : "")
  const wells = useQuery({
    queryKey: ["inventory-wells", projectId, wellPage],
    queryFn: ({ signal }) => listWells(api, wellPage, signal),
    retry: false,
    gcTime: 0,
  })
  const context = wells.data
  const well = chosen ? context?.data.find((item) => item.id === chosen) : context?.data[0]
  return (
    <section className="panel flex min-h-0 flex-col">
      <header className="flex min-h-13 shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2">
        <Boxes className="text-primary" size={18} />
        <h1 className="text-sm font-semibold">Inventory</h1>
        {context && (
          <span className="truncate text-xs text-muted-foreground">{context.project.name}</span>
        )}
        <div className="ml-auto flex items-center gap-2 print:hidden">
          <UnitPrices />
          <NewEntry key={well?.id + day} well={wells.isError ? undefined : well} day={day} />
        </div>
      </header>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2">
        <TowerControl size={16} className="text-muted-foreground" />
        <select
          aria-label="Well"
          className="control max-w-full"
          value={well?.id ?? ""}
          disabled={!context?.data.length || wells.isError}
          onChange={(event) => setChosen(event.target.value)}
        >
          {!well && (
            <option value="">{wells.isPending ? "Loading wells…" : "No well selected"}</option>
          )}
          {context?.data.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        {(wellPage > 1 || (context?.total_pages ?? 0) > 1) && (
          <>
            <Button
              className="control"
              aria-label="Previous wells"
              disabled={wellPage === 1}
              onClick={() => {
                setChosen("")
                setWellPage(wellPage - 1)
              }}
            >
              <ChevronLeft size={14} />
            </Button>
            <Button
              className="control"
              aria-label="Next wells"
              disabled={wellPage >= (context?.total_pages ?? 1)}
              onClick={() => {
                setChosen("")
                setWellPage(wellPage + 1)
              }}
            >
              <ChevronRight size={14} />
            </Button>
          </>
        )}
        {dateControls}
      </div>
      {well && !wells.isError ? (
        <DailyInventory key={well.id + day} wellId={well.id} day={day} wellName={well.name} />
      ) : (
        <InventoryTable
          rows={[]}
          offset={0}
          disabled
          emptyMessage={
            wells.isPending ? (
              <p role="status">Loading inventory…</p>
            ) : wells.isError ? (
              <Failure error={wells.error} retry={() => wells.refetch()} />
            ) : (
              <EmptyInventory
                message={
                  chosen
                    ? "The selected well is unavailable on this page. Select a well."
                    : "Add a well to this project before recording inventory."
                }
                refresh={() => wells.refetch()}
              />
            )
          }
        />
      )}
    </section>
  )
}

function EmptyInventory({ message, refresh }: { message: string; refresh: () => void }) {
  return (
    <>
      <Boxes size={36} className="rounded-lg bg-muted p-2" />
      <p className="font-semibold text-sm text-foreground">No inventory records yet</p>
      <p className="max-w-sm text-xs">{message}</p>
      <Button className="control mt-1 text-xs" onClick={refresh}>
        <RefreshCw size={13} />
        Refresh
      </Button>
    </>
  )
}

function Failure({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="grid justify-items-center gap-2">
      {inventoryError(error)}
      <Button className="control" onClick={retry}>
        Retry
      </Button>
    </div>
  )
}

function DailyInventory({
  wellId,
  wellName,
  day,
}: {
  wellId: string
  wellName: string
  day: string
}) {
  const { api } = useProject()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [action, setAction] = useState<{ edit: InventoryEdit; mode: RowAction["mode"] } | null>(
    null,
  )
  const mounted = useRef(false)
  const active = useRef<InventoryEdit | null>(null)
  const release = useMutation({ mutationFn: (value: InventoryEdit) => cancelEdit(api, value) })
  const { mutate: releaseLock } = release
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (active.current) releaseLock(active.current)
    }
  }, [releaseLock])
  const acquire = useMutation({
    mutationFn: ({ row }: RowAction) => beginEdit(api, row),
    retry: false,
    onSuccess: (edit, { mode }) => {
      if (!mounted.current) return releaseLock(edit)
      active.current = edit
      setAction({ edit, mode })
    },
  })
  function closeEdit(saved: boolean) {
    if (!saved && active.current) releaseLock(active.current)
    active.current = null
    setAction(null)
  }
  const sheet = useQuery({
    queryKey: ["inventory", wellId, day, page, pageSize],
    queryFn: ({ signal }) => listInventory(api, wellId, day, page, pageSize, signal),
    retry: false,
    gcTime: 0,
  })
  const data = sheet.data
  const last = Math.max(1, data?.total_pages ?? 1)
  useEffect(() => {
    if (data && page > last) setPage(last)
  }, [data, page, last])
  return (
    <>
      {(acquire.isError || release.isError) && (
        <p role="alert" className="p-3 text-destructive">
          {inventoryError(acquire.error ?? release.error)}
        </p>
      )}
      <InventoryTable
        wellName={wellName}
        rows={sheet.isError ? [] : (data?.data ?? [])}
        offset={(page - 1) * pageSize}
        onAction={(item) => {
          release.reset()
          acquire.mutate(item)
        }}
        disabled={!!action || sheet.isFetching || acquire.isPending || release.isPending}
        emptyMessage={
          sheet.isPending || (page > last && data) ? (
            <p role="status">Loading inventory…</p>
          ) : sheet.isError ? (
            <Failure error={sheet.error} retry={() => sheet.refetch()} />
          ) : (
            <EmptyInventory
              message={`No movements recorded for ${wellName} on ${day}.`}
              refresh={() => sheet.refetch()}
            />
          )
        }
      />
      {data && !sheet.isError && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t px-4 py-2 text-xs">
          <span className="mr-auto text-muted-foreground">
            {data.total_items} {data.total_items === 1 ? "product" : "products"}
          </span>
          <label>
            Rows per page{" "}
            <select
              className="control"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value))
                setPage(1)
              }}
            >
              {[10, 20, 30, 50].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <Button
            className="control"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft size={14} />
          </Button>
          Page {page} of {last}
          <Button
            className="control"
            aria-label="Next page"
            disabled={page >= last}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight size={14} />
          </Button>
        </div>
      )}
      {action && <EditDialog edit={action.edit} mode={action.mode} onClose={closeEdit} />}
    </>
  )
}

function EditDialog({
  edit,
  mode,
  onClose,
}: {
  edit: InventoryEdit
  mode: RowAction["mode"]
  onClose: (saved: boolean) => void
}) {
  const { api } = useProject()
  const client = useQueryClient()
  const { row } = edit
  const save = useMutation({
    mutationFn: ({ edit, changes }: { edit: InventoryEdit; changes: Movements | null }) =>
      saveEdit(api, edit, changes),
    retry: false,
    onSuccess: () => {
      onClose(true)
      return client.invalidateQueries({ queryKey: ["inventory", row.well_id] })
    },
  })
  function close() {
    if (save.isPending) return
    onClose(false)
    if (save.isError) void client.invalidateQueries({ queryKey: ["inventory", row.well_id] })
  }
  const error = save.isError ? inventoryError(save.error) : undefined
  return (
    <Dialog
      title={mode === "remove" ? "Remove inventory row" : "Edit inventory row"}
      onClose={close}
    >
      <p className="mb-3 text-muted-foreground">
        {row.product_name} · {row.package_label} · {row.operational_date}
      </p>
      {mode === "remove" ? (
        <>
          <p>Remove these movements from this day’s inventory?</p>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <Button className="control" disabled={save.isPending} onClick={close}>
              Cancel
            </Button>
            <Button
              className="bg-destructive px-3 text-destructive-foreground hover:bg-destructive/90"
              disabled={save.isPending || save.isError}
              onClick={() => save.mutate({ edit, changes: null })}
            >
              Remove row
            </Button>
          </div>
        </>
      ) : (
        <MovementForm
          opening={row.has_prior ? row.initial_stock : undefined}
          values={{
            initial: row.initial,
            received: row.daily_received,
            used: row.daily_used,
            returned: row.daily_returned,
          }}
          onSave={(changes) => save.mutate({ edit, changes })}
          pending={save.isPending}
          error={error}
          onCancel={close}
        />
      )}
    </Dialog>
  )
}
