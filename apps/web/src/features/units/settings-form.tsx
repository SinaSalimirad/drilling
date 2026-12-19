import { useProject } from "../../lib/project-context"
import { type Settings, validPreferences } from "@drilling/contracts/units"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import {
  complete,
  defaults,
  type Preferences,
  type Preset,
  presetUnits,
  quantities,
  resolve,
  samePreferences,
} from "@drilling/units"
import { useForm, useStore } from "@tanstack/react-form"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useBlocker } from "@tanstack/react-router"
import { History, LockKeyhole, Pencil, Save } from "lucide-react"
import { type RefObject, useEffect, useRef, useState } from "react"
import { edit, getHistory, message, release, save } from "./api"
import { Fields, labels } from "./fields"
import { settingsKey } from "./index"

const presets: { id: Preset; label: string }[] = [
  { id: "oilfield", label: "Oilfield" },
  { id: "si", label: "SI" },
  { id: "us_customary", label: "US Customary" },
]

export function SettingsForm({
  state,
  canLeave,
  refresh,
}: {
  state: Settings
  canLeave: RefObject<(() => boolean) | null>
  refresh: () => Promise<unknown>
}) {
  const { api } = useProject()
  const client = useQueryClient()
  const { scope, owner_id } = state
  const [lock, setLock] = useState("")
  const consumed = useRef("")
  const [notice, setNotice] = useState("")
  const [history, setHistory] = useState(false)
  const [lost, setLost] = useState(false)
  const acquire = useMutation({
    mutationFn: async () => {
      await refresh()
      return edit(api, { scope, owner_id })
    },
    retry: false,
    onSuccess: (id) => {
      setLock(id)
      setLost(false)
      setNotice("")
    },
  })
  const mutation = useMutation({
    mutationFn: (change: Preferences | string) => save(api, state, lock, change),
    retry: false,
    onSuccess: async (result) => {
      consumed.current = lock
      setLock("")
      setHistory(false)
      form.reset({ preferences: result.preferences })
      client.setQueryData(settingsKey(result), result)
      await client.invalidateQueries({ queryKey: ["unit-settings"] })
      setNotice("Settings saved")
    },
  })
  const form = useForm({
    defaultValues: { preferences: state.preferences },
    onSubmit: ({ value }) => {
      if (
        lock &&
        !lost &&
        !mutation.isPending &&
        validPreferences(scope, value.preferences) &&
        !samePreferences(value.preferences, state.preferences)
      )
        mutation.mutate(value.preferences)
    },
  })
  const draft = useStore(form.store, (s) => s.values.preferences)
  const dirty = !samePreferences(draft, state.preferences)
  const effective = resolve(scope, draft, state.parent)
  const valid = validPreferences(scope, draft)
  const pending = mutation.isPending || acquire.isPending
  const disabled = !lock || lost || pending
  const preset = presets.find((p) =>
    quantities(scope).every((q) => q.presets[p.id] === effective[q.key].unit),
  )
  const error = mutation.error ?? acquire.error

  useEffect(() => {
    if (!lock) return
    const target = { scope, owner_id }
    let active = true
    const timer = setInterval(() => {
      void edit(api, target, lock).catch(() => {
        if (active) setLost(true)
      })
    }, 120000)
    return () => {
      active = false
      clearInterval(timer)
      // Saving consumes the lease in the write transaction.
      if (consumed.current !== lock)
        void release(api, target, lock).catch(() => console.warn("Could not verify unit lock release"))
    }
  }, [api, lock, scope, owner_id])
  useEffect(() => {
    canLeave.current = () =>
      !pending && (!dirty || window.confirm("Discard unsaved unit settings?"))
    return () => {
      canLeave.current = null
    }
  }, [canLeave, dirty, pending])
  useBlocker({
    shouldBlockFn: ({ next }) =>
      next.search.module === "Geometry" && canLeave.current?.() === false,
    enableBeforeUnload: dirty || pending,
  })
  function change(next: Preferences) {
    if (!disabled) form.setFieldValue("preferences", next)
  }
  function reset() {
    if (window.confirm("Remove all overrides and inherit the current parent settings?"))
      change(defaults(scope))
  }
  function apply(id: Preset) {
    if (
      !window.confirm("Replace all unit selections in this scope? Decimal settings will be kept.")
    )
      return
    change({
      ...draft,
      mode: draft.mode === "inherited" ? "partial" : draft.mode,
      units: presetUnits(scope, id),
    })
  }
  function discard() {
    if (dirty && !window.confirm("Discard unsaved unit settings?")) return
    form.reset({ preferences: state.preferences })
    setLock("")
    setLost(false)
    mutation.reset()
    void refresh().catch(() => setNotice("Refresh failed. Reopen to load current settings."))
  }
  return (
    <form
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border bg-card"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <strong>
          {labels[scope]}
          {scope === "geometry" && " · Geometry"}
          {scope === "pumps" && " · Mud Pumps"}
        </strong>
        <span className="rounded border bg-muted px-2 py-1 text-xs capitalize">
          {draft.mode === "partial" ? "Partial override" : draft.mode}
        </span>
        <span className="text-xs text-muted-foreground">v{state.versions[scope]}</span>
        <div className="ml-auto flex gap-2">
          {scope !== "project" && (
            <>
              {draft.mode !== "detached" && (
                <Button
                  type="button"
                  className="control"
                  disabled={disabled}
                  onClick={() => change(complete(scope, effective))}
                >
                  Detach
                </Button>
              )}
              <Button
                type="button"
                className="control"
                disabled={disabled || draft.mode === "inherited"}
                onClick={reset}
              >
                Reset to parent
              </Button>
            </>
          )}
          <Button
            type="button"
            className="control"
            disabled={pending}
            onClick={() => setHistory(true)}
          >
            <History size={14} />
            History
          </Button>
          {!lock && (
            <Button
              type="button"
              disabled={pending}
              className="control"
              onClick={() => acquire.mutate()}
            >
              <Pencil size={14} />
              {pending ? "Opening…" : "Edit"}
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2 text-xs">
        <span className="mr-1 text-muted-foreground">Preset</span>
        {presets.map((p) => (
          <Button
            type="button"
            key={p.id}
            aria-pressed={preset === p}
            disabled={disabled}
            className="control"
            onClick={() => apply(p.id)}
          >
            {p.label}
          </Button>
        ))}
        {!preset && <strong>Custom</strong>}
        <span className="ml-auto text-muted-foreground">Decimals affect display only</span>
      </div>
      <Fields
        scope={scope}
        value={draft}
        effective={effective}
        change={change}
        disabled={disabled}
      />
      {(error || lost || !valid) && (
        <p role="alert" className="border-t p-2 text-destructive">
          {lost
            ? "Edit lock lost. Discard and reopen to refresh."
            : error
              ? message(error)
              : "Check unit selections and decimals."}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t px-3 py-2">
        <span
          role="status"
          className="mr-auto flex items-center gap-2 text-xs text-muted-foreground"
        >
          {lock && <LockKeyhole size={14} />}
          {dirty
            ? "Unsaved changes"
            : lock
              ? "Editing"
              : notice || "Select Edit to change settings"}
        </span>
        <Button type="button" className="control" disabled={!lock || pending} onClick={discard}>
          Discard
        </Button>
        <Button
          type="submit"
          className="bg-primary px-4 text-primary-foreground hover:bg-primary/90"
          disabled={disabled || !dirty || !valid}
        >
          <Save size={14} />
          {mutation.isPending ? "Saving…" : "Save changes"}
        </Button>
      </div>
      {history && (
        <HistoryPanel
          state={state}
          close={() => setHistory(false)}
          enabled={!disabled && !dirty}
          restore={(id) => {
            setHistory(false)
            mutation.mutate(id)
          }}
        />
      )}
    </form>
  )
}

function HistoryPanel({
  state,
  close,
  enabled,
  restore,
}: {
  state: Settings
  close: () => void
  enabled: boolean
  restore: (id: string) => void
}) {
  const { api } = useProject()
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: [...settingsKey(state), "history", page],
    queryFn: ({ signal }) => getHistory(api, state, page, signal),
    retry: false,
  })
  return (
    <Dialog title="Unit settings history" onClose={close}>
      {!enabled && (
        <p className="mb-3 text-muted-foreground">
          Select Edit with a clean draft to restore a version.
        </p>
      )}
      {query.isPending ? (
        "Loading history…"
      ) : query.isError ? (
        <p role="alert">
          {message(query.error)}{" "}
          <Button type="button" onClick={() => query.refetch()}>
            Retry
          </Button>
        </p>
      ) : (
        <>
          {!query.data.data.length && <p>No saved versions.</p>}
          {query.data.data.map(({ version_id, snapshot, recorded_at }) => (
            <details key={version_id} className="border-b py-2">
              <summary className="cursor-pointer">
                v{snapshot.version} · {snapshot.preferences.mode} ·{" "}
                {new Date(recorded_at).toLocaleString()}
              </summary>
              {quantities(state.scope).map((q) => {
                const row = snapshot.effective[q.key]
                return (
                  row && (
                    <div className="flex justify-between text-xs" key={q.key}>
                      <span>{q.label}</span>
                      <span>
                        {q.units.find((u) => u.id === row.unit)?.symbol} · {row.precision} decimals
                      </span>
                    </div>
                  )
                )
              })}
              <Button
                type="button"
                className="control"
                disabled={!enabled || snapshot.version === state.versions[state.scope]}
                onClick={() => {
                  if (
                    window.confirm(
                      "Restore these overrides as a new version? Inherited values follow the current parent.",
                    )
                  )
                    restore(version_id)
                }}
              >
                Restore
              </Button>
            </details>
          ))}
          {query.data.total_pages > 1 && (
            <div>
              <Button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button
                type="button"
                disabled={page >= query.data.total_pages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </Dialog>
  )
}
