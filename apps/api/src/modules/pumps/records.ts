import { type Snapshot, snapshotSchema } from "@drilling/contracts/pumps"
import type { Transaction } from "@drilling/db"
import type { Editor } from "@drilling/db/history"
import { findWell } from "@drilling/db/projects"
import {
  pumpRows,
  recordedPumps,
  saveConfiguration,
  saveOperation,
  savePump,
} from "@drilling/db/pumps"
import { ApiError } from "../../errors/api-error"

export async function authorize(tx: Transaction, editor: Editor, wellId: string, write = false) {
  if (!(await findWell(tx, editor, wellId, write))) throw new ApiError("RESOURCE_NOT_FOUND")
}

export async function records(
  tx: Transaction,
  editor: Editor,
  wellId: string,
  { day, asOf, pumpId }: { day?: string; asOf?: string; pumpId?: string },
): Promise<Snapshot[]> {
  if (asOf)
    return (await recordedPumps(tx, editor, wellId, asOf)).map((r) =>
      snapshotSchema.parse(r.snapshot),
    )
  const { pumps, configurations, operations } = await pumpRows(tx, wellId, day, pumpId)
  function metadata(r: { id: string; version: number; deleted_at: Date | null }) {
    return { id: r.id, version: r.version, deleted: r.deleted_at !== null, well_id: wellId }
  }
  return [
    ...pumps.map((r) =>
      snapshotSchema.parse({
        ...metadata(r),
        entity: "mud_pump",
        name: r.name,
        manufacturer: r.manufacturer,
        model: r.model,
        stroke_length: { value: r.stroke_length_value, unit: r.stroke_length_unit },
        stroke_length_canonical: r.stroke_length_canonical,
        maximum_spm: r.maximum_spm,
        rated_power:
          r.rated_power_value === null
            ? null
            : { value: r.rated_power_value, unit: r.rated_power_unit },
        rated_power_canonical: r.rated_power_canonical,
        rated_pressure:
          r.rated_pressure_value === null
            ? null
            : { value: r.rated_pressure_value, unit: r.rated_pressure_unit },
        rated_pressure_canonical: r.rated_pressure_canonical,
      }),
    ),
    ...configurations.map((r) =>
      snapshotSchema.parse({
        ...metadata(r),
        entity: "pump_configuration",
        pump_id: r.pump_id,
        effective_date: r.effective_date,
        liner_size: { value: r.liner_size_value, unit: r.liner_size_unit },
        liner_size_canonical: r.liner_size_canonical,
        efficiency_percent: r.efficiency_value,
        efficiency_ratio: r.efficiency_ratio,
      }),
    ),
    ...operations.map((r) =>
      snapshotSchema.parse({
        ...metadata(r),
        entity: "pump_operation",
        pump_id: r.pump_id,
        operational_date: r.operational_date,
        is_active: r.is_active,
        spm: r.spm,
      }),
    ),
  ]
}

export async function persist(tx: Transaction, editor: Editor, row: Snapshot) {
  const base = {
    id: row.id,
    version: row.version,
    deleted_at: row.deleted ? new Date() : null,
    deleted_by: row.deleted ? editor.actor_id : null,
  }
  switch (row.entity) {
    case "mud_pump":
      return savePump(tx, {
        ...base,
        well_id: row.well_id,
        name: row.name,
        manufacturer: row.manufacturer,
        model: row.model,
        stroke_length_unit: row.stroke_length.unit,
        stroke_length_value: row.stroke_length.value,
        stroke_length_canonical: row.stroke_length_canonical,
        maximum_spm: row.maximum_spm,
        rated_power_value: row.rated_power?.value ?? null,
        rated_power_unit: row.rated_power?.unit ?? null,
        rated_power_canonical: row.rated_power_canonical,
        rated_pressure_value: row.rated_pressure?.value ?? null,
        rated_pressure_unit: row.rated_pressure?.unit ?? null,
        rated_pressure_canonical: row.rated_pressure_canonical,
      })
    case "pump_configuration":
      return saveConfiguration(tx, {
        ...base,
        pump_id: row.pump_id,
        effective_date: row.effective_date,
        liner_size_value: row.liner_size.value,
        liner_size_unit: row.liner_size.unit,
        liner_size_canonical: row.liner_size_canonical,
        efficiency_value: row.efficiency_percent,
        efficiency_unit: "%",
        efficiency_ratio: row.efficiency_ratio,
      })
    case "pump_operation":
      return saveOperation(tx, {
        ...base,
        pump_id: row.pump_id,
        operational_date: row.operational_date,
        is_active: row.is_active,
        spm: row.spm,
      })
  }
}
