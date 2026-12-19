import { createRigSchema, waterDepthSchema } from "@drilling/contracts/rigs"
import { Button } from "@drilling/ui/components/button"
import { DEPTH_UNITS } from "@drilling/units"

export function emptyRig(unit: string) {
  return { name: "", type: "", depth: "", unit }
}
type RigDraft = ReturnType<typeof emptyRig>

export function rigPayload(draft: RigDraft) {
  const { name, type, depth, unit } = draft
  if (!name && !type && !depth) return undefined
  return {
    name,
    type,
    water_depth: depth.trim()
      ? { value: /^\d+(?:\.\d{1,2})?$/.test(depth.trim()) ? Number(depth) : Number.NaN, unit }
      : undefined,
  }
}

export function rigErrors(draft: RigDraft, required = false) {
  const input = rigPayload(draft)
  if (!input && !required) return
  if (createRigSchema.safeParse(input).success) return
  return {
    name: !draft.name.trim() || draft.name.includes("\0") ? "Enter a valid Rig name." : undefined,
    type: !draft.type ? "Select a Rig type." : undefined,
    depth:
      draft.type === "offshore" && !waterDepthSchema.safeParse(input?.water_depth).success
        ? "Enter 0–99,999.99 with up to two decimals."
        : undefined,
  }
}

export function RigFields({
  value,
  change,
  required = false,
  unit,
}: {
  value: RigDraft
  change: (rig: RigDraft) => void
  required?: boolean
  unit: string
}) {
  const errors = rigErrors(value, required)
  const offshore = value.type === "offshore"
  return (
    <fieldset className="grid gap-3 border-t pt-3">
      <legend className="pr-2 font-semibold">
        {required ? "New destination Rig" : "Rig Information — Optional"}
      </legend>
      <p className="text-xs text-muted-foreground">
        Enter both name and type. Offshore Rigs also require water depth.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid content-start gap-1">
          Rig name
          <input
            className="control w-full"
            maxLength={128}
            value={value.name}
            aria-invalid={!!errors?.name}
            onChange={(e) => change({ ...value, name: e.target.value })}
          />
          {errors?.name && <span className="text-xs text-destructive">{errors.name}</span>}
        </label>
        <label className="grid content-start gap-1">
          Rig type
          <select
            className="control w-full"
            value={value.type}
            aria-invalid={!!errors?.type}
            onChange={(e) => {
              const type = e.target.value
              change({ ...value, type, depth: type === "offshore" ? value.depth : "" })
            }}
          >
            <option value="">Select type</option>
            <option value="onshore">Onshore</option>
            <option value="offshore">Offshore</option>
          </select>
          {errors?.type && <span className="text-xs text-destructive">{errors.type}</span>}
        </label>
      </div>
      <div className="flex items-end gap-2">
        <label className="grid min-w-0 flex-1 gap-1">
          Water depth {offshore && "(required)"}
          <input
            className="control w-full"
            disabled={!offshore}
            aria-required={offshore}
            aria-invalid={!!errors?.depth}
            inputMode="decimal"
            value={value.depth}
            onChange={(e) => change({ ...value, depth: e.target.value })}
          />
        </label>
        <select
          className="control"
          aria-label="Water depth unit"
          disabled={!offshore}
          value={value.unit}
          onChange={(e) => change({ ...value, unit: e.target.value })}
        >
          {DEPTH_UNITS.map((id) => (
            <option key={id}>{id}</option>
          ))}
        </select>
        {!required && (
          <Button type="button" onClick={() => change(emptyRig(unit))}>
            Clear Rig
          </Button>
        )}
      </div>
      {errors?.depth && (
        <span role="alert" className="text-xs text-destructive">
          {errors.depth}
        </span>
      )}
    </fieldset>
  )
}
