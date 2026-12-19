import { useProject } from "../../lib/project-context"
import { errorResponse } from "@drilling/contracts/errors"
import { type Change, type Confirmation, pumpInput, type Snapshot } from "@drilling/contracts/pumps"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { type Effective, registry } from "@drilling/units"
import { useForm, useStore } from "@tanstack/react-form"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useBlocker } from "@tanstack/react-router"
import { type RefObject, useEffect, useRef, useState } from "react"
import { acquire, apply, message, preview, release, versions } from "./api"
import { presentation } from "./measurements"
import { type EditorRequest, type PumpWorkspace, views } from "./use-pumps"

const titles = {
  mud_pump: "Pump",
  pump_configuration: "Configuration",
  pump_operation: "Daily Operation",
}
function describe(row: Snapshot) {
  switch (row.entity) {
    case "mud_pump":
      return [
        row.name,
        row.manufacturer,
        row.model,
        `Stroke ${row.stroke_length.value} ${row.stroke_length.unit}`,
        row.maximum_spm && `Max ${row.maximum_spm} SPM`,
        row.rated_power && `${row.rated_power.value} ${row.rated_power.unit}`,
        row.rated_pressure && `${row.rated_pressure.value} ${row.rated_pressure.unit}`,
      ]
        .filter(Boolean)
        .join(" · ")
    case "pump_configuration":
      return `${row.effective_date} · Liner ${row.liner_size.value} ${row.liner_size.unit} · ${row.efficiency_percent}%`
    case "pump_operation":
      return `${row.operational_date} · ${row.is_active ? "Active" : "Inactive"} · ${row.spm} SPM`
  }
}

function History({ w, row }: { w: PumpWorkspace; row: Snapshot }) {
  const { api } = useProject()
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: ["pumps", w.list.data?.project.id, row.well_id, row.entity, row.id, page],
    queryFn: ({ signal }) => versions(api, row, page, signal),
    retry: false,
  })
  return (
    <Dialog title={`${titles[row.entity]} history`} onClose={() => w.open(undefined)}>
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
              {!snapshot.deleted && row.version !== snapshot.version && (
                <Button
                  onClick={() => w.open({ entity: row.entity, row, mode: "restore", version_id })}
                >
                  Restore v{snapshot.version}
                </Button>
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

type Props = {
  w: PumpWorkspace
  request: EditorRequest
  preferences: Effective
  canLeave: RefObject<(() => boolean) | null>
}
export function PumpDialog(props: Props) {
  const { request, w } = props
  return request.mode === "history" && request.row ? (
    <History row={request.row} w={w} />
  ) : (
    <Editor {...props} />
  )
}

function defaults(row: Snapshot | undefined, prefs: Effective, day: string) {
  const pump = row?.entity === "mud_pump" ? row : undefined
  const config = row?.entity === "pump_configuration" ? row : undefined
  const operation = row?.entity === "pump_operation" ? row : undefined
  return {
    name: pump?.name ?? "",
    manufacturer: pump?.manufacturer ?? "",
    model: pump?.model ?? "",
    stroke: String(pump?.stroke_length.value ?? ""),
    stroke_unit: pump?.stroke_length.unit ?? prefs.stroke_length.unit,
    maximum: String(pump?.maximum_spm ?? ""),

    power: String(pump?.rated_power?.value ?? ""),
    power_unit: pump?.rated_power?.unit ?? prefs.power.unit,
    pressure: String(pump?.rated_pressure?.value ?? ""),
    pressure_unit: pump?.rated_pressure?.unit ?? prefs.pressure.unit,
    effective_date: config?.effective_date ?? day,
    liner: String(config?.liner_size.value ?? ""),
    liner_unit: config?.liner_size.unit ?? prefs.diameter.unit,
    efficiency: String(config?.efficiency_percent ?? ""),
    status: operation ? (operation.is_active ? "active" : "inactive") : "",
    spm: String(operation?.spm ?? ""),
  }
}
type Draft = ReturnType<typeof defaults>
function payload(entity: Snapshot["entity"], d: Draft, pump_id: string, operational_date: string) {
  switch (entity) {
    case "mud_pump":
      return {
        entity,
        name: d.name,
        manufacturer: d.manufacturer.trim() || null,
        model: d.model.trim() || null,
        stroke_length: { value: Number(d.stroke), unit: d.stroke_unit },
        maximum_spm: d.maximum ? Number(d.maximum) : null,
        rated_power: d.power ? { value: Number(d.power), unit: d.power_unit } : null,
        rated_pressure: d.pressure ? { value: Number(d.pressure), unit: d.pressure_unit } : null,
      }
    case "pump_configuration":
      return {
        entity,
        pump_id,
        effective_date: d.effective_date,
        liner_size: { value: Number(d.liner), unit: d.liner_unit },
        efficiency_percent: Number(d.efficiency),
      }
    case "pump_operation":
      return {
        entity,
        pump_id,
        operational_date,
        is_active: d.status ? d.status === "active" : undefined,
        spm: d.spm ? Number(d.spm) : undefined,
      }
  }
}

function Editor({ w, request, preferences, canLeave }: Props) {
  const { api } = useProject()
  const { row, entity, mode, version_id } = request
  const { wellId, day } = w
  const source =
    row && row.entity !== "mud_pump"
      ? w.query.data?.rows.find((r) => r.pump.id === row.pump_id)
      : w.selected
  const client = useQueryClient()
  const [lock, setLock] = useState("")
  const [lost, setLost] = useState("")
  const consumed = useRef(false)
  const [feedback, setFeedback] = useState("")
  const review = useMutation({
    mutationFn: (change: Change) => preview(api, wellId, change),
    retry: false,
  })
  const save = useMutation({
    mutationFn: (confirmation: Confirmation) => apply(api, wellId, confirmation),
    retry: false,
    onSuccess: async (saved) => {
      consumed.current = true
      await client.invalidateQueries({ queryKey: ["pumps"] })
      if (saved.entity === "mud_pump" && !saved.deleted) {
        w.setPump(saved.id)
        if (!row) w.setView(views[2])
      }
      if (saved.entity === "pump_configuration") {
        w.setPump(saved.pump_id)
        w.setConfig(saved.id)
      }
      w.open(undefined)
    },
    onError: (error, confirmation) => {
      if (errorResponse.safeParse(error).data?.code === "CASCADE_PREVIEW_STALE")
        review.mutate(confirmation.change)
    },
  })
  const pending = review.isPending || save.isPending
  const disabled = pending || !!lost || (!!row && !lock)
  const form = useForm({
    defaultValues: defaults(row, preferences, day),
    onSubmit: ({ value }) => {
      if (disabled || review.data) return
      setFeedback("")
      save.reset()
      const guard = row
        ? { entity: row.entity, entity_id: row.id, expected_version: row.version, lock_id: lock }
        : undefined
      if (guard && mode === "delete") return review.mutate({ ...guard, action: "delete" })
      if (guard && mode === "restore" && version_id)
        return review.mutate({ ...guard, action: "restore", version_id })
      const result = pumpInput.safeParse(payload(entity, value, source?.pump.id ?? "", day))
      if (!result.success) {
        const issue = result.error.issues[0]
        setFeedback(`${issue.path.join(" ")} · ${issue.message}`)
        return
      }
      const input = result.data
      review.mutate(guard ? { ...guard, action: "update", input } : { action: "create", input })
    },
  })
  const dirty = useStore(form.store, (s) => s.isDirty)
  useEffect(() => {
    if (!row) return
    let active = true,
      id = ""
    const drop = (key: string) =>
      release(api, row, key).catch(() => console.warn("Pump lock release unverified"))
    // A cancelled mount must not compete with the next editor for the same lease.
    const start = setTimeout(() => {
      void acquire(api, row)
        .then((key) => {
          if (!active) return drop(key)
          id = key
          setLock(key)
        })
        .catch((error) => {
          if (active) setLost(message(error))
        })
    }, 0)
    const timer = setInterval(() => {
      if (id && !consumed.current)
        void acquire(api, row, id).catch((error) => {
          if (active) setLost(message(error))
        })
    }, 120000)
    return () => {
      active = false
      clearTimeout(start)
      clearInterval(timer)
      if (id && !consumed.current) drop(id)
    }
  }, [api, row])
  useEffect(() => {
    canLeave.current = () => !pending && (!dirty || window.confirm("Discard unsaved pump changes?"))
    return () => {
      canLeave.current = null
    }
  }, [canLeave, dirty, pending])
  useBlocker({
    shouldBlockFn: ({ next }) =>
      next.search.module === "Geometry" && canLeave.current?.() === false,
    enableBeforeUnload: dirty || pending,
  })
  function close() {
    if (canLeave.current?.() !== false) w.open(undefined)
  }
  function field(key: keyof Draft, label: string, type = "text", required = false) {
    return (
      <form.Field name={key}>
        {(f) => (
          <label className="grid gap-1">
            <span>
              {label}
              {required && (
                <span className="text-primary" aria-hidden="true">
                  {" "}
                  *
                </span>
              )}
            </span>
            <input
              className="control w-full min-w-0"
              type={type}
              required={required}
              step={type === "number" ? "any" : undefined}
              value={f.state.value}
              onChange={(e) => f.handleChange(e.target.value)}
            />
          </label>
        )}
      </form.Field>
    )
  }
  function measure(
    key: "stroke" | "power" | "pressure" | "liner",
    label: string,
    quantity: string,
    required = false,
  ) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_4.7rem] items-end gap-1">
        {field(key, label, "number", required)}
        <form.Field name={`${key}_unit`}>
          {(f) => (
            <select
              aria-label={`${label} unit`}
              className="control"
              value={f.state.value}
              onChange={(e) => f.handleChange(e.target.value)}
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
  function confirm(scope: Confirmation["scope"]) {
    if (!disabled && review.data && review.variables)
      save.mutate({
        scope,
        proposed_id: review.data.proposed.id,
        change: review.variables,
        token: review.data.token,
      })
  }
  const action = mode === "edit" ? (row ? "Edit" : "New") : mode === "delete" ? "Delete" : "Restore"
  const impact = review.data
  const calculation = impact?.calculation
  const { unit, display } = presentation(preferences)
  return (
    <Dialog title={`${action} ${titles[entity]}`} onClose={close}>
      <p className="mb-4 rounded-md bg-muted px-3 py-2 text-xs font-medium">
        {w.well?.name} ·{" "}
        {entity === "mud_pump"
          ? "Triplex · Single-acting"
          : `${source?.pump.name ?? "Pump"} · ${day}`}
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
          <fieldset className="space-y-3" disabled={disabled} hidden={!!impact}>
            {mode !== "edit" && row ? (
              <p>{describe(row)}</p>
            ) : entity === "mud_pump" ? (
              <>
                {field("name", "Pump name", "text", true)}
                <div className="grid gap-3 sm:grid-cols-2">
                  {field("manufacturer", "Manufacturer")}
                  {field("model", "Model")}
                  {measure("stroke", "Stroke length", "stroke_length", true)}
                  {field("maximum", "Maximum SPM", "number")}
                  {measure("power", "Rated power", "power")}
                  {measure("pressure", "Rated pressure", "pressure")}
                </div>
              </>
            ) : entity === "pump_configuration" ? (
              <>
                {source?.configuration && (
                  <p className="text-xs text-muted-foreground">
                    Effective on {day} · {describe(source.configuration)}
                  </p>
                )}
                {field("effective_date", "Effective date", "date", true)}
                {measure("liner", "Liner size", "diameter", true)}
                {field("efficiency", "Volumetric efficiency (%)", "number", true)}
              </>
            ) : (
              <>
                {source && <p className="text-xs">{describe(source.pump)}</p>}
                <p>
                  {source?.configuration ? describe(source.configuration) : "Missing configuration"}
                </p>
                <Button
                  type="button"
                  onClick={() => {
                    if (canLeave.current?.() !== false) {
                      if (source) w.setPump(source.pump.id)
                      w.setView(views[2])
                      w.open(undefined)
                    }
                  }}
                >
                  Manage configurations
                </Button>
                <form.Field name="status">
                  {(f) => (
                    <label className="grid gap-1">
                      Status *
                      <select
                        required
                        className="control"
                        value={f.state.value}
                        onChange={(e) => f.handleChange(e.target.value)}
                      >
                        <option value="">Select status</option>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </label>
                  )}
                </form.Field>
                {field("spm", "SPM", "number", true)}
                <p className="text-xs text-muted-foreground">
                  Enter positive SPM for an active pump or 0 for an inactive pump.
                </p>
              </>
            )}
            <div className="flex items-center justify-end gap-2 border-t pt-3">
              {mode === "edit" && (
                <span className="mr-auto text-xs text-muted-foreground">* Required</span>
              )}
              <Button type="button" onClick={close}>
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-primary px-4 text-primary-foreground hover:bg-primary-hover"
              >
                {mode === "edit" && !row ? "Review" : "Review impact"}
              </Button>
            </div>
          </fieldset>
          {impact && (
            <div className="space-y-3">
              <strong>
                {!impact.changed
                  ? "No changes to save"
                  : mode === "edit"
                    ? "Review before saving"
                    : `Confirm ${mode}`}
              </strong>
              <p>{describe(impact.proposed)}</p>
              {calculation && (
                <div className="space-y-1 rounded-md bg-muted p-3 tabular-nums">
                  {calculation.calculation_error ? (
                    <p role="alert">Calculation out of range.</p>
                  ) : !calculation.displacement ? (
                    <p role="alert">No effective configuration. Flow cannot be calculated.</p>
                  ) : (
                    <>
                      <p>
                        Theoretical displacement{" "}
                        {display(
                          "displacement",
                          calculation.displacement.theoretical_bbl_per_stroke,
                        )}{" "}
                        {unit("displacement")}
                      </p>
                      <p>
                        Actual displacement{" "}
                        {display("displacement", calculation.displacement.actual_bbl_per_stroke)}{" "}
                        {unit("displacement")}
                      </p>
                      {calculation.flow && (
                        <p className="font-semibold text-primary">
                          Flow rate {display("flow_rate", calculation.flow.us_gal_per_min)}{" "}
                          {unit("flow_rate")}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}
              {impact.above_maximum_dates.length > 0 && (
                <p role="alert" className="rounded bg-warning-surface p-2 text-warning">
                  SPM exceeds the rated maximum on {impact.above_maximum_dates.join(", ")}. You can
                  still save.
                </p>
              )}
              {impact.affected.length > 0 && (
                <p>{impact.affected.length} affected daily calculations</p>
              )}
              {impact.affected.map((item) => (
                <div key={item.operation_id} className="border-b py-1 text-xs">
                  {item.operational_date} · v{item.version} ·{" "}
                  {display("flow_rate", item.before_flow)} → {display("flow_rate", item.after_flow)}{" "}
                  {unit("flow_rate")}
                  <p>
                    Displacement {display("displacement", item.before_displacement)} →{" "}
                    {display("displacement", item.after_displacement)} {unit("displacement")}
                  </p>
                  <p>
                    Configuration {item.before_date ?? "—"} → {item.after_date ?? "—"}
                  </p>
                </div>
              ))}
              {impact.affected.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Live results will update. Recorded status and SPM stay unchanged.
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
                <Button type="button" disabled={pending} onClick={close}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    review.reset()
                    save.reset()
                  }}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  disabled={disabled}
                  className={
                    mode === "delete"
                      ? "bg-destructive px-3 text-destructive-foreground hover:bg-destructive/90"
                      : "bg-primary px-3 text-primary-foreground hover:bg-primary-hover"
                  }
                  onClick={() => confirm("source")}
                >
                  {!impact.changed
                    ? "Finish"
                    : impact.affected.length
                      ? "Confirm source only"
                      : mode === "edit"
                        ? "Save"
                        : `Confirm ${mode}`}
                </Button>
                {impact.affected.length > 0 && (
                  <Button
                    type="button"
                    disabled={disabled}
                    className="control"
                    onClick={() => confirm("all")}
                  >
                    Confirm with all affected rows locked
                  </Button>
                )}
              </div>
            </div>
          )}
          {(feedback || review.error || save.error) && (
            <p role="alert" className="mt-3 text-error">
              {feedback || message(review.error ?? save.error)}
            </p>
          )}
          {pending && <p role="status">Working…</p>}
        </form>
      )}
      {(lost || (row && !lock)) && (
        <Button className="mt-3" disabled={pending} onClick={close}>
          Cancel
        </Button>
      )}
    </Dialog>
  )
}
