import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { useForm } from "@tanstack/react-form"
import { kinds } from "./geometry"
import type { Workspace } from "./use-workspace"

const primary = "bg-primary px-4 text-primary-foreground hover:bg-primary/90"
function actions(cancel: () => void, submit: string) {
  return (
    <div className="col-span-full flex justify-end gap-2 border-t pt-4">
      <Button type="button" className="control" onClick={cancel}>
        Cancel
      </Button>
      <Button type="submit" className={primary}>
        {submit}
      </Button>
    </div>
  )
}

export function GeometryDialog({ w }: { w: Workspace }) {
  const { editor, bore, selected } = w
  const modifying = editor === "Edit section"
  const record = modifying ? selected : undefined
  const branch = editor === "New sidetrack"
  const creatingBore = branch || editor === "New wellbore"
  const cancel = () => w.edit(null)
  const form = useForm({
    defaultValues: {
      name: "",
      kickoff: "",
      layer: record?.layer ?? "Actual",
      kind: record?.kind ?? "Open hole",
      diameter: record?.diameter.toString() ?? "",
      top: record?.top.toString() ?? "",
      bottom: record?.bottom.toString() ?? "",
    },
    validators: {
      onSubmit: ({ value: v }) => {
        if (creatingBore) {
          if (!v.name.trim()) return "Enter a wellbore name."
          if (
            branch &&
            (!v.kickoff || !Number.isFinite(Number(v.kickoff)) || Number(v.kickoff) < 0)
          )
            return "Enter a non-negative sample kickoff MD."
        } else if (
          ![v.top, v.bottom, v.diameter].every((n) => n !== "" && Number.isFinite(Number(n))) ||
          Number(v.diameter) <= 0 ||
          Number(v.top) < 0 ||
          Number(v.bottom) <= Number(v.top)
        )
          return "For this drawing, enter a positive diameter and a bottom MD greater than the non-negative top MD."
        return undefined
      },
    },
    onSubmit: ({ value: v }) => {
      if (creatingBore)
        w.saveBore({
          id: crypto.randomUUID(),
          name: v.name.trim(),
          parent: branch && bore ? bore.id : null,
          kickoff: branch ? Number(v.kickoff) : null,
          shared: [],
        })
      else if (bore && (!modifying || w.editable))
        w.saveSection({
          id: record?.id ?? crypto.randomUUID(),
          owner: bore.id,
          layer: v.layer,
          kind: v.kind,
          diameter: Number(v.diameter),
          top: Number(v.top),
          bottom: Number(v.bottom),
        })
    },
  })
  function dismiss() {
    if (!form.state.isDirty || window.confirm("Discard unsaved changes?")) cancel()
  }
  if (!editor) return null
  if (editor === "Remove section" || editor === "Reset sample") {
    const remove = editor === "Remove section"
    return (
      <Dialog title={editor} onClose={cancel}>
        <p>
          {remove
            ? `Remove the ${selected?.layer} ${selected?.kind} from ${bore?.name} and all inherited views? Its comparison partner, if any, will remain unmatched.`
            : "Replace all local sample changes with the original example?"}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button className="control" onClick={cancel}>
            Cancel
          </Button>
          <Button
            className="bg-destructive px-4 text-white hover:bg-destructive/90"
            onClick={w.confirm}
          >
            {remove ? "Remove" : "Reset"}
          </Button>
        </div>
      </Dialog>
    )
  }
  return (
    <Dialog title={editor} onClose={dismiss}>
      <p className="mb-4 text-xs text-muted-foreground">
        {bore?.name} · Local preview · Changes disappear on reload
      </p>
      <form
        className="grid grid-cols-2 gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void form.handleSubmit()
        }}
      >
        {creatingBore ? (
          <>
            <form.Field name="name">
              {(f) => (
                <label className="col-span-full grid gap-1">
                  Wellbore name
                  <input
                    className="control"
                    required
                    value={f.state.value}
                    onChange={(e) => f.handleChange(e.target.value)}
                  />
                </label>
              )}
            </form.Field>
            {branch && (
              <p className="col-span-full text-xs text-muted-foreground">
                Branch from {bore?.name}. New branches show their own sections only. Shared
                intervals are defined only in the sample.
              </p>
            )}
          </>
        ) : (
          <>
            <form.Field name="layer">
              {(f) => (
                <label className="grid gap-1">
                  Geometry
                  <select
                    className="control"
                    disabled={modifying}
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
                  Section type
                  <select
                    className="control"
                    value={f.state.value}
                    onChange={(e) => f.handleChange(kinds[e.target.selectedIndex])}
                  >
                    {kinds.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
              )}
            </form.Field>
          </>
        )}
        {(["kickoff", "diameter", "top", "bottom"] as const).map(
          (key) =>
            (key === "kickoff" ? branch : !creatingBore) && (
              <form.Field key={key} name={key}>
                {(f) => (
                  <label className="grid gap-1">
                    {key === "diameter" ? (
                      <form.Subscribe selector={(s) => s.values.kind}>
                        {(kind) =>
                          kind === "Open hole" ? "Hole diameter (in)" : "Outside diameter (in)"
                        }
                      </form.Subscribe>
                    ) : key === "kickoff" ? (
                      "Kickoff MD (ft)"
                    ) : key === "top" ? (
                      "Top MD (ft)"
                    ) : (
                      "Bottom MD (ft)"
                    )}
                    <input
                      type="number"
                      step="any"
                      required
                      className="control min-w-0"
                      value={f.state.value}
                      onChange={(e) => f.handleChange(e.target.value)}
                    />
                  </label>
                )}
              </form.Field>
            ),
        )}
        {!creatingBore && (
          <p className="col-span-full text-xs text-muted-foreground">
            {modifying
              ? "Only this record changes. Shared views reference the same record."
              : "New records remain unmatched. No pairing is inferred."}
          </p>
        )}
        <form.Subscribe selector={(s) => s.errors}>
          {(errors) =>
            errors.length > 0 ? (
              <p className="col-span-full text-destructive" role="alert">
                {errors[0]}
              </p>
            ) : null
          }
        </form.Subscribe>
        {actions(dismiss, creatingBore ? "Create" : "Save section")}
      </form>
    </Dialog>
  )
}
