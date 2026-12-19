import { pumpFlow, totalUsGalPerMin, triplexDisplacement } from "@drilling/calculations/pumps"
import {
  type Configuration,
  type DailyOperation,
  type Pump,
  type Snapshot,
  type SummaryQuery,
  summarySchema,
} from "@drilling/contracts/pumps"
import { db } from "@drilling/db"
import type { Editor } from "@drilling/db/history"
import { authorize, records } from "./records"

export function timeline(data: Snapshot[], pumpId: string) {
  return data
    .filter(
      (r): r is Configuration =>
        r.entity === "pump_configuration" && r.pump_id === pumpId && !r.deleted,
    )
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date))
}
export function effective(configs: Configuration[], day: string) {
  return configs.find((c) => c.effective_date <= day) ?? null
}

export function calculate(
  pump: Pump,
  configuration: Configuration | null,
  operation: DailyOperation | null,
) {
  let displacement = null
  try {
    if (configuration)
      displacement = triplexDisplacement(
        configuration.liner_size_canonical,
        pump.stroke_length_canonical,
        configuration.efficiency_ratio,
      )
    const flow =
      displacement && operation ? pumpFlow(displacement.actual_bbl_per_stroke, operation.spm) : null
    return { displacement, flow, calculation_error: false }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return { displacement, flow: null, calculation_error: true }
  }
}

export function summarize(data: Snapshot[], wellId: string, query: SummaryQuery) {
  const day = query.operational_date
  const pumps = data
    .filter((r): r is Pump => r.entity === "mud_pump" && !r.deleted)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  const ids = new Set(pumps.map((p) => p.id))
  const dates = new Map<string, DailyOperation[]>()
  for (const r of data) {
    if (
      r.entity !== "pump_operation" ||
      r.deleted ||
      !ids.has(r.pump_id) ||
      r.operational_date > day
    )
      continue
    const group = dates.get(r.operational_date) ?? []
    group.push(r)
    dates.set(r.operational_date, group)
  }
  // Only an entirely unrecorded day can inherit a complete count.
  const count_date = dates.has(day)
    ? dates.get(day)?.length === pumps.length
      ? day
      : null
    : ([...dates.keys()]
        .sort()
        .reverse()
        .find((d) => dates.get(d)?.length === pumps.length) ?? null)
  const count = count_date ? dates.get(count_date) : undefined
  const configurations: Configuration[] = []
  const rows = pumps.map((pump) => {
    const configs = timeline(data, pump.id)
    configurations.push(...configs)
    const configuration = effective(configs, day)
    const operation = dates.get(day)?.find((o) => o.pump_id === pump.id) ?? null
    return {
      pump,
      configuration,
      operation,
      missing_configuration: !configuration,
      above_maximum_spm:
        !!operation && pump.maximum_spm !== null && operation.spm > pump.maximum_spm,
      ...calculate(pump, configuration, operation),
    }
  })
  let total = null
  if (rows.length && rows.every((r) => r.operation && (!r.operation.is_active || r.flow))) {
    try {
      total = totalUsGalPerMin(
        rows.flatMap((r) => (r.operation?.is_active && r.flow ? [r.flow.us_gal_per_min] : [])),
      )
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
    }
  }
  return summarySchema.parse({
    well_id: wellId,
    operational_date: day,
    recorded_as_of: query.recorded_as_of ?? null,
    rows,
    configurations,
    deleted: data.filter(
      (r) => r.deleted && (r.entity !== "pump_operation" || r.operational_date === day),
    ),
    active_count: count?.filter((o) => o.is_active).length ?? null,
    count_date,
    count_sources: count?.map(({ id, version }) => ({ id, version })) ?? [],
    total_us_gal_per_min: total,
    incomplete: total === null,
  })
}

export const readOnly = { isolationLevel: "repeatable read", accessMode: "read only" } as const
export function pumpSummary(editor: Editor, wellId: string, query: SummaryQuery) {
  return db.transaction(async (tx) => {
    await authorize(tx, editor, wellId)
    return summarize(
      await records(tx, editor, wellId, {
        day: query.operational_date,
        asOf: query.recorded_as_of,
      }),
      wellId,
      query,
    )
  }, readOnly)
}
