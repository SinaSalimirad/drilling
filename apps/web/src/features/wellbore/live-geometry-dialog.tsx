import { useProject } from "../../lib/project-context"
import {
  componentKinds,
  diameterLabel,
  type GeometryChange,
  type GeometryConfirmation,
  type GeometryRecord,
  geometryInput,
  tubular,
} from "@drilling/contracts/geometry"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { convert, registry } from "@drilling/units"
import { useForm, useStore } from "@tanstack/react-form"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useBlocker } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { message } from "./api"
import { section } from "./geometry"
import { apply, lease, preview, releaseGeometry, versions } from "./geometry-api"
import type { Workspace } from "./use-workspace"

const primary = "bg-primary px-4 text-primary-foreground hover:bg-primary-hover"
function describe(r: GeometryRecord) {
  return `${r.layer} · ${r.name ?? ""} ${r.kind} · ${diameterLabel(r.kind)} ${r.diameter.value} ${r.diameter.unit}${r.inside_diameter ? ` · ID ${r.inside_diameter.value} ${r.inside_diameter.unit}` : ""} · MD ${r.top_md.value} ${r.top_md.unit} – ${r.bottom_md.value} ${r.bottom_md.unit}`
}
export function LiveGeometryDialog({ w }: { w: Workspace }) {
  const [row] = useState(
    w.editor === "Section history"
      ? w.record
      : w.editor === "Add section"
        ? undefined
        : w.selected?.source,
  )
  const [restore, setRestore] = useState<string>()
  const [owner] = useState(w.bore?.id)
  if (!w.bore || owner !== w.bore.id || (!row && w.editor !== "Add section"))
    return (
      <Dialog title="Geometry unavailable" onClose={() => w.edit(null)}>
        Refresh and select an owned record.
      </Dialog>
    )
  if (w.editor === "Section history" && row && !restore)
    return <History w={w} row={row} restore={setRestore} />
  return <Editor w={w} row={row} bore={w.bore.id} restore={restore} />
}
function History({
  w,
  row,
  restore,
}: {
  w: Workspace
  row: GeometryRecord
  restore: (id: string) => void
}) {
  const { api } = useProject()
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: ["geometry", row.well_id, row.wellbore_id, "history", row.id, page],
    queryFn: ({ signal }) => versions(api, row, page, signal),
    retry: false,
  })
  return (
    <Dialog title="Geometry history" onClose={() => w.edit(null)}>
      {query.isPending ? (
        "Loading history…"
      ) : query.isError ? (
        <p role="alert">
          {message(query.error)} <Button onClick={() => query.refetch()}>Retry</Button>
        </p>
      ) : (
        <>
          {query.data.data.map(({ version_id, snapshot, operation, recorded_at }) => (
            <article key={version_id} className="space-y-1 border-b py-3">
              <strong>
                v{snapshot.version} · {operation}
              </strong>
              <p className="text-xs text-muted-foreground">{recorded_at}</p>
              <p>{describe(snapshot)}</p>
              <Button onClick={() => w.viewAt(recorded_at)}>View geometry</Button>
              {!snapshot.deleted && snapshot.version !== row.version && (
                <Button onClick={() => restore(version_id)}>Restore v{snapshot.version}</Button>
              )}
            </article>
          ))}
          <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Button disabled={page >= query.data.total_pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </>
      )}
    </Dialog>
  )
}

function Editor({
  w,
  row,
  bore,
  restore,
}: {
  w: Workspace
  row?: GeometryRecord
  bore: string
  restore?: string
}) {
  const { api } = useProject()
  const client = useQueryClient()
  const removing = w.editor === "Remove section"
  const [units] = useState(w.units)
  const [lock, setLock] = useState("")
  const [lost, setLost] = useState("")
  const [problem, setProblem] = useState("")
  const consumed = useRef(false)
  const review = useMutation({
    mutationFn: (change: GeometryChange) => preview(api, w.well, bore, change),
    retry: false,
  })
  const save = useMutation({
    mutationFn: (confirmation: GeometryConfirmation) => apply(api, w.well, bore, confirmation),
    retry: false,
    onSuccess: async (result) => {
      consumed.current = true
      await client.invalidateQueries({ queryKey: ["geometry", w.well] })
      w.edit(null)
      if (!result.deleted) w.pick(section(result))
    },
  })
  const pending = review.isPending || save.isPending
  const disabled = pending || !!lost || !!(row && !lock) || !w.canWrite
  useEffect(() => {
    if (!row) return
    let active = true
    let key = ""
    const release = (id: string) =>
      releaseGeometry(api, row, id).catch(() => console.warn("Geometry lease release unverified"))
    const start = setTimeout(() => {
      void lease(api, row)
        .then((id) => {
          if (!active) return release(id)
          key = id
          setLock(id)
        })
        .catch((error) => {
          if (active) setLost(message(error))
        })
    }, 0)
    const timer = setInterval(() => {
      if (key && !consumed.current)
        void lease(api, row, key).catch((error) => {
          if (active) setLost(message(error))
        })
    }, 120000)
    return () => {
      active = false
      clearTimeout(start)
      clearInterval(timer)
      if (key && !consumed.current) void release(key)
    }
  }, [api, row])
  const form = useForm({
    defaultValues: {
      layer: row?.layer ?? "Actual",
      kind: row?.kind ?? "Hole section",
      name: row?.name ?? "",
      top: String(row?.top_md.value ?? ""),
      top_unit: row?.top_md.unit ?? units.depth,
      bottom: String(row?.bottom_md.value ?? ""),
      bottom_unit: row?.bottom_md.unit ?? units.depth,
      inside: String(row?.inside_diameter?.value ?? ""),
      inside_unit: row?.inside_diameter?.unit ?? units.diameter,
      diameter: String(row?.diameter.value ?? ""),
      diameter_unit: row?.diameter.unit ?? units.diameter,
    },
    onSubmit: ({ value: v }) => {
      if (disabled || review.data) return
      setProblem("")
      save.reset()
      const guard = row
        ? { geometry_id: row.id, expected_version: row.version, lock_id: lock }
        : undefined
      if (guard && restore)
        return review.mutate({ ...guard, action: "restore", version_id: restore })
      if (guard && removing) return review.mutate({ ...guard, action: "delete" })
      const parsed = geometryInput.safeParse({
        name: v.name.trim() || null,
        layer: v.layer,
        kind: v.kind,
        top_md: { value: v.top === "" ? undefined : Number(v.top), unit: v.top_unit },
        bottom_md: { value: Number(v.bottom), unit: v.bottom_unit },
        inside_diameter: tubular(v.kind) ? { value: Number(v.inside), unit: v.inside_unit } : null,
        diameter: { value: Number(v.diameter), unit: v.diameter_unit },
      })
      if (!parsed.success) {
        const issue = parsed.error.issues[0]
        setProblem(`${issue.path.join(" ")} · ${issue.message}`)
        return
      }
      review.mutate(
        guard
          ? { ...guard, action: "update", input: parsed.data }
          : { action: "create", input: parsed.data },
      )
    },
  })
  const dirty = useStore(form.store, (s) => s.isDirty)
  const kind = useStore(form.store, (s) => s.values.kind)
  const canClose = () => !pending && (!dirty || window.confirm("Discard unsaved geometry changes?"))
  useBlocker({ shouldBlockFn: () => !canClose(), enableBeforeUnload: pending || dirty })
  function close() {
    if (canClose()) w.edit(null)
  }
  function measurement(key: "top" | "bottom" | "diameter" | "inside", label: string) {
    const quantity = key === "diameter" || key === "inside" ? "diameter" : "depth"
    return (
      <div className="grid grid-cols-[1fr_5rem] items-end gap-2">
        <form.Field name={key}>
          {(f) => (
            <label className="grid gap-1">
              {label}
              <input
                required
                className="control min-w-0"
                type="number"
                step="any"
                value={f.state.value}
                onChange={(e) => f.handleChange(e.target.value)}
              />
            </label>
          )}
        </form.Field>
        <form.Field name={`${key}_unit`}>
          {(f) => (
            <select
              aria-label={`${label} unit`}
              className="control"
              value={f.state.value}
              onChange={(e) => {
                const unit = e.target.value
                const value = form.getFieldValue(key)
                if (value !== "") {
                  try {
                    const converted = convert(quantity, Number(value), f.state.value, unit)
                    form.setFieldValue(key, String(converted))
                  } catch (error) {
                    if (!(error instanceof RangeError)) throw error
                    setProblem("Measurement exceeds the supported range.")
                    return
                  }
                }
                setProblem("")
                f.handleChange(unit)
              }}
            >
              {registry
                .find((q) => q.key === quantity)
                ?.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.symbol}
                  </option>
                ))}
            </select>
          )}
        </form.Field>
      </div>
    )
  }
  const impact = review.data
  function confirm() {
    if (disabled || !impact || !review.variables) return
    save.mutate({
      scope: "source",
      change: review.variables,
      proposed_id: impact.proposed.id,
      token: impact.token,
    })
  }
  return (
    <Dialog title={restore ? "Restore section" : (w.editor ?? "Geometry")} onClose={close}>
      <p className="mb-3 text-xs text-muted-foreground">
        {w.current?.name} · {w.bore?.name} {row && `· v${row.version}`}
      </p>
      {lost ? (
        <p role="alert">{lost}</p>
      ) : row && !lock ? (
        <p role="status">Acquiring edit lock…</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void form.handleSubmit()
          }}
        >
          <fieldset hidden={!!impact} disabled={disabled} className="space-y-3">
            {row && (removing || restore) ? (
              <p>Current record · {describe(row)}</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <form.Field name="layer">
                    {(f) => (
                      <label className="grid gap-1">
                        Geometry
                        <select
                          disabled={!!row}
                          className="control"
                          value={f.state.value}
                          onChange={(e) =>
                            f.handleChange(e.target.value === "Actual" ? "Actual" : "Planned")
                          }
                        >
                          <option>Actual</option>
                          <option>Planned</option>
                        </select>
                      </label>
                    )}
                  </form.Field>
                  <form.Field name="kind">
                    {(f) => (
                      <label className="grid gap-1">
                        Component
                        <select
                          disabled={!!row}
                          className="control"
                          value={f.state.value}
                          onChange={(e) => f.handleChange(componentKinds[e.target.selectedIndex])}
                        >
                          {componentKinds.map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                      </label>
                    )}
                  </form.Field>
                </div>
                <form.Field name="name">
                  {(f) => (
                    <label className="grid gap-1">
                      Name (optional)
                      <input
                        className="control"
                        value={f.state.value}
                        onChange={(e) => f.handleChange(e.target.value)}
                      />
                    </label>
                  )}
                </form.Field>
                {measurement("top", "Top MD")}
                {measurement("bottom", "Bottom MD")}
                {measurement("diameter", diameterLabel(kind))}
                {tubular(kind) && measurement("inside", "Inside diameter")}
              </>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" className={primary}>
                Review impact
              </Button>
            </div>
          </fieldset>
          {impact && (
            <div className="space-y-3">
              <strong>
                {impact.changed ? `Review ${review.variables?.action}` : "No changes"}
              </strong>
              <p>{describe(impact.proposed)}</p>
              <p className="text-xs text-muted-foreground">
                Source only · No saved dependent results. Inventory sections and other layers stay
                unchanged.
                {impact.branch_unverified &&
                  " Branch applicability is unverified. Ancestor records remain unresolved."}
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    review.reset()
                    save.reset()
                  }}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  className={primary}
                  disabled={disabled || save.isError}
                  onClick={confirm}
                >
                  {impact.changed
                    ? removing
                      ? "Confirm removal"
                      : restore
                        ? "Confirm restore"
                        : "Save"
                    : "Finish"}
                </Button>
              </div>
            </div>
          )}
          {(problem || review.error || save.error) && (
            <p role="alert" className="mt-3 text-error">
              {problem || message(review.error ?? save.error)}
            </p>
          )}
        </form>
      )}
    </Dialog>
  )
}
