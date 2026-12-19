import type { Well } from "@drilling/contracts/projects"
import { type Assignment, migrationSchema, operationalDate } from "@drilling/contracts/rigs"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { formatMeasurement } from "@drilling/units"
import { useForm } from "@tanstack/react-form"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { assignments, listRigs, migrate, projectError, setupDepth } from "./api"
import { emptyRig, RigFields, rigErrors, rigPayload } from "./rig-fields"

function describe(rig: Assignment["rig"]) {
  return `${rig.name} · ${rig.type} · ${rig.id.slice(0, 8)}`
}
function useTimeline(well: Well, page: number, day: string) {
  return useQuery({
    queryKey: ["rig-assignments", well.project_id, well.id, page, day],
    queryFn: ({ signal }) => assignments(well, page, day, signal),
    retry: false,
  })
}
function useDepth(well: Well) {
  return useQuery({
    queryKey: ["setup-depth", well.project_id, well.id],
    queryFn: ({ signal }) => setupDepth(well.project_id, well.id, signal),
    retry: false,
  })
}

export function RigHistory({ well, close }: { well: Well; close: () => void }) {
  const [page, setPage] = useState(1)
  const filter = useForm({ defaultValues: { day: "" } })
  const depth = useDepth(well)
  return (
    <Dialog title={`Rig history · ${well.name}`} onClose={close}>
      <filter.Field name="day">
        {(field) => (
          <>
            <label className="grid gap-1">
              Operational date
              <input
                className="control"
                type="date"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </label>
            <Timeline
              well={well}
              page={page}
              day={field.state.value}
              change={setPage}
              depth={depth.data}
            />
          </>
        )}
      </filter.Field>
      {depth.isError && <p role="alert">{projectError(depth.error)}</p>}
    </Dialog>
  )
}
function Timeline({
  well,
  page,
  day,
  change,
  depth,
}: {
  well: Well
  page: number
  day: string
  change: (page: number) => void
  depth?: { unit: string; precision: number }
}) {
  const history = useTimeline(well, page, day)
  if (history.isPending) return <p role="status">Loading assignments…</p>
  if (history.isError) return <p role="alert">{projectError(history.error)}</p>
  const { applicable, total_pages, data } = history.data
  return (
    <div className="mt-3 grid gap-3 break-words">
      {day && (
        <p role="status" className="rounded-md bg-muted p-3">
          {applicable ? describe(applicable.rig) : "Unassigned"} on {day}
        </p>
      )}
      <h3 className="font-semibold">All assignments · read only</h3>
      {!data.length && <p>No Rig assignments.</p>}
      {data.map(({ id, rig, effective_from, effective_to, remarks, versions }) => (
        <article key={id} className="grid min-w-0 gap-1 border-t pt-3">
          <strong>{describe(rig)}</strong>
          <p>
            From {effective_from} ·{" "}
            {effective_to ? `Until ${effective_to} (exclusive)` : "Open-ended"}
          </p>
          {depth && rig.water_depth && (
            <p>
              Water depth ·{" "}
              {formatMeasurement("depth", rig.water_depth_ft, depth.unit, depth.precision)}{" "}
              {depth.unit}
            </p>
          )}
          {remarks && <p className="whitespace-pre-wrap">{remarks}</p>}
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">Recorded versions ({versions.length})</summary>
            {versions.map(({ version_id, recorded_at, snapshot }) => (
              <div key={version_id} className="mt-2">
                <p>
                  v{snapshot.version} · {recorded_at}
                </p>
                <p>
                  {describe(snapshot.rig)} · {snapshot.effective_from} to{" "}
                  {snapshot.effective_to ?? "open"}
                </p>
                {snapshot.rig.water_depth && (
                  <p>
                    Entered depth · {snapshot.rig.water_depth.value} {snapshot.rig.water_depth.unit}
                  </p>
                )}
                {snapshot.remarks && <p>{snapshot.remarks}</p>}
              </div>
            ))}
          </details>
        </article>
      ))}
      {total_pages > 1 && (
        <div className="flex items-center justify-between">
          <Button disabled={page <= 1} onClick={() => change(page - 1)}>
            Previous
          </Button>
          {page} / {total_pages}
          <Button disabled={page >= total_pages} onClick={() => change(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  )
}

type MigrationProps = {
  well: Well
  lock: string
  pending: (value: boolean) => void
  consumed: () => void
  close: () => void
}
export function MigrationDialog(props: MigrationProps) {
  const { well } = props
  const context = useQuery({
    queryKey: ["migration", well.id, props.lock],
    queryFn: async ({ signal }) => {
      const [history, rigs, depth] = await Promise.all([
        assignments(well, 1, "", signal),
        listRigs(well.project_id, signal),
        setupDepth(well.project_id, well.id, signal),
      ])
      return { latest: history.latest, rigs, unit: depth.unit }
    },
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })
  if (context.isPending) return <p role="status">Loading assignments and Rigs…</p>
  if (context.isError)
    return (
      <p role="alert">
        {projectError(context.error)} <Button onClick={() => context.refetch()}>Retry</Button>
      </p>
    )
  return <MigrationForm {...props} {...context.data} />
}
function MigrationForm({
  well,
  lock,
  pending,
  consumed,
  close,
  latest,
  rigs,
  unit,
}: MigrationProps & { latest: Assignment | null; rigs: Assignment["rig"][]; unit: string }) {
  const client = useQueryClient()
  const [invalid, setInvalid] = useState(false)
  const save = useMutation({
    mutationFn: (input: Parameters<typeof migrate>[1]) => migrate(well, input),
    retry: false,
    onMutate: () => pending(true),
    onSettled: () => pending(false),
    onSuccess: async () => {
      consumed()
      await Promise.all([
        client.invalidateQueries({ queryKey: ["rig-assignments", well.project_id] }),
        client.invalidateQueries({ queryKey: ["project-rigs", well.project_id] }),
      ])
      close()
    },
  })
  const form = useForm({
    defaultValues: { destination: "", effective_from: "", remarks: "", rig: emptyRig(unit) },
    onSubmit: ({ value }) => {
      if (save.isPending) return
      const selected = rigs.find((rig) => rig.id === value.destination)
      const body = migrationSchema.safeParse({
        lock_id: lock,
        expected_version: well.version,
        expected_assignment: latest ? { id: latest.id, version: latest.version } : null,
        destination: selected
          ? { kind: "existing", id: selected.id, version: selected.version }
          : { kind: "new", rig: rigPayload(value.rig) },
        effective_from: value.effective_from,
        remarks: value.remarks,
      })
      setInvalid(!body.success)
      if (body.success) save.mutate(body.data)
    },
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <fieldset disabled={save.isPending} className="grid gap-3">
        <div className="grid gap-1 break-words rounded-md bg-muted p-3">
          <strong>Well · {well.name}</strong>
          <p>
            Rig before Migration ·{" "}
            {latest ? `${describe(latest.rig)} from ${latest.effective_from}` : "Unassigned"}
          </p>
        </div>
        <form.Field name="destination">
          {(field) => (
            <>
              <label className="grid gap-1">
                Destination Rig
                <select
                  className="control w-full"
                  required
                  value={field.state.value}
                  onChange={(e) => {
                    field.handleChange(e.target.value)
                    if (e.target.value !== "new") form.resetField("rig")
                  }}
                >
                  <option value="">Select destination</option>
                  <option value="new">Create new Rig</option>
                  {rigs
                    .filter((rig) => rig.id !== latest?.rig.id)
                    .map((rig) => (
                      <option key={rig.id} value={rig.id}>
                        {describe(rig)}
                      </option>
                    ))}
                </select>
              </label>
              {field.state.value === "new" && (
                <form.Field
                  name="rig"
                  validators={{ onChange: ({ value }) => rigErrors(value, true) }}
                >
                  {(rig) => (
                    <RigFields
                      required
                      unit={unit}
                      value={rig.state.value}
                      change={(next) => rig.handleChange(next)}
                    />
                  )}
                </form.Field>
              )}
            </>
          )}
        </form.Field>
        <form.Field
          name="effective_from"
          validators={{
            onChange: ({ value }) =>
              !operationalDate.safeParse(value).success
                ? "Enter a valid calendar date."
                : latest && value <= latest.effective_from
                  ? `Choose a date after ${latest.effective_from}.`
                  : undefined,
          }}
        >
          {(field) => (
            <label className="grid gap-1">
              Effective date
              <input
                required
                className="control"
                type="date"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
              <span className="text-xs text-destructive">{field.state.meta.errors[0]}</span>
            </label>
          )}
        </form.Field>
        <form.Field name="remarks">
          {(field) => (
            <label className="grid gap-1">
              Remarks (optional)
              <textarea
                className="rounded-md border p-2"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </label>
          )}
        </form.Field>
        <p className="text-xs text-muted-foreground">
          {latest
            ? "The assignment above ends when the destination starts."
            : "This will be the first assignment."}{" "}
          Scheduled changes cannot be cancelled.
        </p>
        {invalid && (
          <p role="alert" className="text-destructive">
            Check the destination Rig, date and remarks.
          </p>
        )}
        {save.isError && (
          <p role="alert" className="text-destructive">
            {projectError(save.error)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            className="bg-primary px-3 text-primary-foreground hover:bg-primary/90"
          >
            {save.isPending ? "Saving…" : "Confirm Migration"}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
