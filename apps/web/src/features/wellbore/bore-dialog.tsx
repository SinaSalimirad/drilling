import { useProject } from "../../lib/project-context"
import {
  type CreateWellbore,
  createWellboreSchema,
  WELLBORE_STATUSES,
  type Wellbore,
} from "@drilling/contracts/wellbore"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { DEPTH_UNITS, fromCanonical, toCanonical } from "@drilling/units"
import { useForm } from "@tanstack/react-form"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { acquire, create, currentVersion, message, release, rename, renew } from "./api"
import { HistoryDialog } from "./history-dialog"
import type { Workspace } from "./use-workspace"

const primary = "bg-primary px-4 text-primary-foreground hover:bg-primary/90"
type Saved = (row: Wellbore) => Promise<void>

export function BoreDialog({ w }: { w: Workspace }) {
  const client = useQueryClient()
  const [target] = useState(w.saved)
  const [wellId] = useState(w.well)
  const [depthUnit] = useState(w.units.depth)
  const close = () => w.edit(null)
  const saved: Saved = async (row) => {
    await client.cancelQueries({ queryKey: ["wellbores", row.well_id] })
    client.setQueryData<Wellbore[]>(["wellbores", row.well_id], (rows) =>
      rows?.some((b) => b.id === row.id)
        ? rows.map((b) => (b.id === row.id ? row : b))
        : [...(rows ?? []), row],
    )
    void client.invalidateQueries({ queryKey: ["wellbore-history", row.id] })
    void client.invalidateQueries({ queryKey: ["wellbores", row.well_id] })
    w.choose(row.id)
    close()
  }
  if (w.editor === "Wellbore history" && target)
    return <HistoryDialog row={target} saved={saved} close={close} />
  if (w.editor === "Rename wellbore" && target)
    return <RenameDialog row={target} saved={saved} close={close} />
  if (w.editor === "New wellbore" || (w.editor === "New sidetrack" && target))
    return (
      <CreateDialog
        unit={depthUnit}
        wellId={wellId}
        parent={w.editor === "New sidetrack" ? target : undefined}
        saved={saved}
        close={close}
      />
    )
  return (
    <Dialog title="Wellbore unavailable" onClose={close}>
      Refresh and select a saved wellbore.
    </Dialog>
  )
}

type Actions = { saved: Saved; close: () => void }
function CreateDialog({
  unit,
  wellId,
  parent,
  saved,
  close,
}: Actions & { unit: string; wellId: string; parent?: Wellbore }) {
  const { api } = useProject()
  const save = useMutation({
    mutationFn: (input: CreateWellbore) => create(api, wellId, input),
    onSuccess: saved,
    retry: false,
  })
  const min = parent?.kickoff_md_ft ?? 0
  const form = useForm({
    defaultValues: { name: "", status: "", md: "", unit },
    validators: {
      onSubmit: ({ value }) => {
        if (!value.name.trim()) return "Enter a wellbore name."
        if (!value.status) return "Select an initial status."
        if (parent) {
          try {
            if (!value.md || toCanonical("depth", Number(value.md), value.unit) < min)
              return `Enter a kickoff MD of at least ${fromCanonical("depth", min, value.unit)} ${value.unit}.`
          } catch {
            return "Enter a finite kickoff depth within the supported range."
          }
        }
      },
    },
    onSubmit: ({ value }) => {
      const result = createWellboreSchema.safeParse({
        name: value.name,
        status: value.status,
        parent_wellbore_id: parent?.id ?? null,
        kickoff_md: parent ? { value: Number(value.md), unit: value.unit } : null,
      })
      if (result.success && !save.isPending) save.mutate(result.data)
    },
  })
  function cancel() {
    if (!save.isPending && (!form.state.isDirty || window.confirm("Discard unsaved changes?")))
      close()
  }
  return (
    <Dialog title={parent ? "New sidetrack" : "New wellbore"} onClose={cancel}>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <p className="text-xs text-muted-foreground">
          {parent ? `Parent · ${parent.name}` : "Create the main bore for this well."} Status cannot
          be changed after creation.
        </p>
        <form.Field name="name">
          {(f) => (
            <label className="grid gap-1">
              Wellbore name
              <input
                className="control"
                required
                maxLength={128}
                value={f.state.value}
                disabled={save.isPending}
                onChange={(e) => f.handleChange(e.target.value)}
              />
            </label>
          )}
        </form.Field>
        <form.Field name="status">
          {(f) => (
            <label className="grid gap-1">
              Initial status
              <select
                className="control"
                required
                disabled={save.isPending}
                value={f.state.value}
                onChange={(e) => f.handleChange(e.target.value)}
              >
                <option value="">Select status</option>
                {WELLBORE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>
          )}
        </form.Field>
        {parent && (
          <>
            <form.Field name="unit">
              {(f) => (
                <label className="grid gap-1">
                  Kickoff MD unit
                  <select
                    className="control"
                    disabled={save.isPending}
                    value={f.state.value}
                    onChange={(event) => {
                      const current = form.state.values.md
                      if (
                        current &&
                        !window.confirm("Change the input unit and clear the entered depth?")
                      )
                        return
                      form.setFieldValue("md", "")
                      f.handleChange(event.target.value)
                    }}
                  >
                    {DEPTH_UNITS.map((id) => (
                      <option key={id}>{id}</option>
                    ))}
                  </select>
                </label>
              )}
            </form.Field>
            <form.Field name="md">
              {(f) => (
                <label className="grid gap-1">
                  Continuous kickoff MD
                  <input
                    className="control"
                    required
                    type="number"
                    step="any"
                    min={0}
                    disabled={save.isPending}
                    value={f.state.value}
                    onChange={(e) => f.handleChange(e.target.value)}
                  />
                  <span className="text-xs text-muted-foreground">
                    <form.Subscribe selector={(s) => s.values.unit}>
                      {(id) => `Minimum ${fromCanonical("depth", min, id)} ${id}. `}
                    </form.Subscribe>
                    Parent extent is unverified. Kickoff cannot be changed after creation.
                  </span>
                </label>
              )}
            </form.Field>
          </>
        )}
        <form.Subscribe selector={(s) => s.errors}>
          {(errors) => errors[0] && <p role="alert">{errors[0]}</p>}
        </form.Subscribe>
        {save.isError && (
          <p role="alert" className="text-destructive">
            {message(save.error)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" className="control" disabled={save.isPending} onClick={cancel}>
            Cancel
          </Button>
          <Button type="submit" className={primary} disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Create"}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function RenameDialog({ row, close, saved }: Actions & { row: Wellbore }) {
  const { api } = useProject()
  const lock = useRef<string | null>(null)
  const [ready, setReady] = useState(false)
  const [failure, setFailure] = useState("")
  const { mutateAsync: start } = useMutation({ mutationFn: (value: Wellbore) => acquire(api, value), retry: false })
  const { mutateAsync: extend } = useMutation({
    mutationFn: (id: string) => renew(api, row, id),
    retry: false,
  })
  useEffect(() => {
    let disposed = false
    let timer: number
    function failed(error: unknown) {
      if (!disposed) {
        if (lock.current) discard(lock.current)
        lock.current = null
        setReady(false)
        setFailure(message(error))
      }
    }
    function schedule() {
      timer = window.setTimeout(async () => {
        if (!lock.current) return
        try {
          await extend(lock.current)
          if (!disposed) schedule()
        } catch (error) {
          failed(error)
        }
      }, 120000)
    }
    function discard(id: string) {
      void release(api, row, id).catch(() => console.warn("Could not verify wellbore lock release"))
    }
    // Delay acquisition until mounted, including React development remounts.
    timer = window.setTimeout(async () => {
      try {
        const lease = await start(row)
        if (disposed) {
          discard(lease.lock_id)
          return
        }
        lock.current = lease.lock_id
        const version = await currentVersion(api, row)
        if (disposed) return
        if (version !== row.version) {
          setFailure("Version changed. Close this dialog and refresh before editing.")
          lock.current = null
          discard(lease.lock_id)
          return
        }
        setReady(true)
        schedule()
      } catch (error) {
        failed(error)
      }
    }, 0)
    return () => {
      disposed = true
      clearTimeout(timer)
      if (lock.current) discard(lock.current)
      lock.current = null
    }
  }, [api, row, start, extend])
  const save = useMutation({
    mutationFn: (input: { name: string; id: string }) => rename(api, row, input.id, input.name),
    retry: false,
    onSuccess: async (result) => {
      lock.current = null
      await saved(result)
    },
  })
  const form = useForm({
    defaultValues: { name: row.name },
    onSubmit: ({ value }) => {
      if (ready && lock.current && value.name.trim() && !save.isPending && !save.isError)
        save.mutate({ id: lock.current, name: value.name })
    },
  })
  function cancel() {
    if (!save.isPending && (!form.state.isDirty || window.confirm("Discard unsaved changes?")))
      close()
  }
  return (
    <Dialog title="Rename wellbore" onClose={cancel}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void form.handleSubmit()
        }}
      >
        <p className="text-xs text-muted-foreground">
          {row.name} · v{row.version} ·{" "}
          {ready ? "Edit lock active" : failure ? "Lock unavailable" : "Acquiring lock…"}
        </p>
        <form.Field name="name">
          {(f) => (
            <label className="grid gap-1">
              Wellbore name
              <input
                className="control"
                required
                maxLength={128}
                pattern=".*\S.*"
                disabled={!ready || save.isPending}
                value={f.state.value}
                onChange={(e) => f.handleChange(e.target.value)}
              />
            </label>
          )}
        </form.Field>
        {(failure || save.isError) && (
          <p role="alert" className="text-destructive">
            {failure || message(save.error)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" className="control" disabled={save.isPending} onClick={cancel}>
            Cancel
          </Button>
          <Button
            type="submit"
            className={primary}
            disabled={!ready || save.isPending || save.isError}
          >
            {save.isPending ? "Saving…" : "Save name"}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
