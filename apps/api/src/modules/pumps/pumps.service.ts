import { createHmac, randomBytes } from "node:crypto"
import { isDeepStrictEqual } from "node:util"
import { leaseResponseSchema } from "@drilling/contracts/editing"
import {
  type Change,
  type Confirmation,
  impactSchema,
  type PumpInput,
  pumpHistory,
  type Snapshot,
  snapshotSchema,
  type Target,
} from "@drilling/contracts/pumps"
import { db, type Transaction } from "@drilling/db"
import {
  acquireLock,
  type Editor,
  history,
  readVersion,
  recordVersion,
  releaseLock,
  renewLock,
  requireLock,
} from "@drilling/db/history"
import { pumpOwner } from "@drilling/db/pumps"
import { toCanonical } from "@drilling/units"
import { ApiError } from "../../errors/api-error"
import { finishEdit, verifyEdit } from "../../shared/editing"
import { pagination } from "../../shared/pagination"
import { authorize, persist, records } from "./records"
import { calculate, effective, readOnly, timeline } from "./summary"

function find(data: Snapshot[], target: Target) {
  const row = data.find((r) => r.entity === target.entity && r.id === target.entity_id)
  if (!row) throw new ApiError("RESOURCE_NOT_FOUND")
  return row
}
function resource(row: Snapshot): Target {
  return { entity: row.entity, entity_id: row.id }
}

async function ownedTarget(tx: Transaction, wellId: string, { entity, entity_id }: Target) {
  if (!(await pumpOwner(tx, wellId, entity, entity_id))) throw new ApiError("RESOURCE_NOT_FOUND")
  return { entity, entity_id }
}

export function versions(
  editor: Editor,
  wellId: string,
  target: Target,
  query: Parameters<typeof pagination>[0],
) {
  return db.transaction(async (tx) => {
    await authorize(tx, editor, wellId)
    const owned = await ownedTarget(tx, wellId, target)
    const page = pagination(query)
    const result = await history(tx, editor, owned, page)
    return pumpHistory.parse({
      ...page.info(result.total),
      data: result.data.map((v) => ({
        version_id: v.id,
        recorded_at: v.recorded_at_utc,
        actor_id: v.actor_id,
        operation: v.operation,
        snapshot: v.snapshot,
      })),
    })
  }, readOnly)
}

export function lease(
  editor: Editor,
  wellId: string,
  target: Target,
  seconds: number,
  id?: string,
) {
  return db.transaction(async (tx) => {
    await authorize(tx, editor, wellId, true)
    const owned = await ownedTarget(tx, wellId, target)
    const lock = id
      ? await renewLock(tx, editor, owned, id, seconds)
      : await acquireLock(tx, editor, owned, seconds)
    if (!lock) throw new ApiError(id ? "LOCK_EXPIRED" : "RESOURCE_LOCKED")
    return leaseResponseSchema.parse({
      lock_id: lock.lock_id,
      expires_at: lock.expires_at.toISOString(),
    })
  })
}
export function cancel(editor: Editor, wellId: string, target: Target, id: string) {
  return db.transaction(async (tx) => {
    await authorize(tx, editor, wellId, true)
    const owned = await ownedTarget(tx, wellId, target)
    if (!(await releaseLock(tx, editor, owned, id))) throw new ApiError("LOCK_EXPIRED")
    return { released: true }
  })
}

function canonical(input: PumpInput) {
  try {
    switch (input.entity) {
      case "mud_pump":
        return {
          ...input,
          stroke_length_canonical: toCanonical(
            "stroke_length",
            input.stroke_length.value,
            input.stroke_length.unit,
          ),
          rated_power_canonical: input.rated_power
            ? toCanonical("power", input.rated_power.value, input.rated_power.unit)
            : null,
          rated_pressure_canonical: input.rated_pressure
            ? toCanonical("pressure", input.rated_pressure.value, input.rated_pressure.unit)
            : null,
        }
      case "pump_configuration":
        return {
          ...input,
          liner_size_canonical: toCanonical(
            "diameter",
            input.liner_size.value,
            input.liner_size.unit,
          ),
          efficiency_ratio: toCanonical("efficiency", input.efficiency_percent, "%"),
        }
      case "pump_operation":
        return input
    }
  } catch (error) {
    if (error instanceof RangeError) throw new ApiError("INVALID_INPUT")
    throw error
  }
}

function draft(input: PumpInput, well_id: string, id: string, version: number) {
  const result = snapshotSchema.safeParse({
    ...canonical(input),
    well_id,
    id,
    deleted: false,
    version,
  })
  if (!result.success) throw new ApiError("INVALID_INPUT")
  return result.data
}

async function proposal(
  tx: Transaction,
  editor: Editor,
  wellId: string,
  data: Snapshot[],
  change: Change,
  proposedId?: string,
) {
  if (change.action === "create") {
    return draft(change.input, wellId, proposedId ?? crypto.randomUUID(), 1)
  }
  const current = find(data, change)
  if (current.version !== change.expected_version) throw new ApiError("VERSION_CONFLICT")
  if (current.deleted && change.action !== "restore") throw new ApiError("RESOURCE_NOT_FOUND")
  let next: Snapshot
  if (change.action === "restore") {
    const saved = await readVersion(tx, editor, resource(current), change.version_id)
    if (!saved || saved.operation === "delete") throw new ApiError("RESOURCE_NOT_FOUND")
    next = snapshotSchema.parse(saved.snapshot)
  } else if (change.action === "delete") next = { ...current, deleted: true }
  else next = draft(change.input, wellId, current.id, current.version)
  if (
    next.id !== current.id ||
    next.entity !== current.entity ||
    next.well_id !== wellId ||
    (next.entity !== "mud_pump" &&
      (current.entity === "mud_pump" || current.pump_id !== next.pump_id)) ||
    (next.entity === "pump_operation" &&
      current.entity === "pump_operation" &&
      next.operational_date !== current.operational_date)
  )
    throw new ApiError("INVALID_INPUT")
  next.version = current.version
  if (!isDeepStrictEqual(current, next)) next.version++
  return next
}

function validate(data: Snapshot[], row: Snapshot) {
  if (row.entity === "mud_pump") {
    if (
      row.deleted &&
      data.some((r) => !r.deleted && r.entity !== "mud_pump" && r.pump_id === row.id)
    )
      throw new ApiError("PUMP_IN_USE")
    return
  }
  const pump = find(data, { entity: "mud_pump", entity_id: row.pump_id })
  if (pump.deleted) throw new ApiError("RESOURCE_NOT_FOUND")
  if (row.deleted) return
  for (const r of data) {
    if (r.deleted || r.id === row.id || r.entity === "mud_pump" || r.pump_id !== row.pump_id)
      continue
    if (
      (row.entity === "pump_configuration" &&
        r.entity === "pump_configuration" &&
        row.effective_date === r.effective_date) ||
      (row.entity === "pump_operation" &&
        r.entity === "pump_operation" &&
        row.operational_date === r.operational_date)
    )
      throw new ApiError("DUPLICATE_RECORD")
  }
}

// Compare resolved dependencies, including both intervals of a moved boundary.
function effects(data: Snapshot[], row: Snapshot) {
  if (row.entity === "pump_operation") return []
  const id = row.entity === "mud_pump" ? row.id : row.pump_id
  const pump = data.find((r) => r.entity === "mud_pump" && r.id === id)
  if (pump?.entity !== "mud_pump") return []
  const next = row.entity === "mud_pump" ? row : pump
  const before = timeline(data, id)
  const after = timeline(
    [...data.filter((r) => r.entity !== row.entity || r.id !== row.id), row],
    id,
  )
  return data
    .flatMap((r) => {
      if (r.entity !== "pump_operation" || r.pump_id !== id || r.deleted) return []
      const a = effective(before, r.operational_date),
        b = effective(after, r.operational_date)
      if (
        a?.id === b?.id &&
        a?.version === b?.version &&
        (!a || pump.stroke_length_canonical === next.stroke_length_canonical)
      )
        return []
      const prior = calculate(pump, a, r)
      const revised = calculate(next, b, r)
      return [
        {
          before_displacement: prior.displacement?.actual_bbl_per_stroke ?? null,
          after_displacement: revised.displacement?.actual_bbl_per_stroke ?? null,
          operation_id: r.id,
          operational_date: r.operational_date,
          version: r.version,
          before_date: a?.effective_date ?? null,
          after_date: b?.effective_date ?? null,
          before_flow: prior.flow?.us_gal_per_min ?? null,
          after_flow: revised.flow?.us_gal_per_min ?? null,
        },
      ]
    })
    .sort((a, b) => a.operational_date.localeCompare(b.operational_date))
}

const previewKey = randomBytes(32)
async function plan(
  tx: Transaction,
  editor: Editor,
  wellId: string,
  data: Snapshot[],
  change: Change,
  proposedId?: string,
) {
  const proposed = await proposal(tx, editor, wellId, data, change, proposedId)
  validate(data, proposed)
  const changed = change.action === "create" || proposed.version !== change.expected_version
  const affected = changed ? effects(data, proposed) : []
  const pumpId = proposed.entity === "mud_pump" ? proposed.id : proposed.pump_id
  const dependencies = data
    .filter((r) => (r.entity === "mud_pump" ? r.id : r.pump_id) === pumpId)
    .map((r) => [r.entity, r.id, r.version])
    .sort((a, b) => String(a[1]).localeCompare(String(b[1])))
  const token = createHmac("sha256", previewKey)
    .update(JSON.stringify([editor, wellId, change, proposed, dependencies, affected]))
    .digest("hex")
  const pump =
    proposed.entity === "mud_pump"
      ? proposed
      : data.find((r) => r.entity === "mud_pump" && r.id === pumpId)
  let calculation = null
  if (pump?.entity === "mud_pump" && !proposed.deleted) {
    if (proposed.entity === "pump_configuration") {
      calculation = calculate(pump, proposed, null)
    } else if (proposed.entity === "pump_operation") {
      const configuration = effective(timeline(data, pumpId), proposed.operational_date)
      calculation = calculate(pump, configuration, proposed)
    }
  }
  const above_maximum_dates: string[] = []
  if (pump?.entity === "mud_pump" && pump.maximum_spm !== null && !proposed.deleted) {
    const operations =
      proposed.entity === "pump_operation" ? [proposed] : proposed.entity === "mud_pump" ? data : []
    for (const r of operations) {
      if (
        r.entity === "pump_operation" &&
        !r.deleted &&
        r.pump_id === pumpId &&
        r.spm > pump.maximum_spm
      )
        above_maximum_dates.push(r.operational_date)
    }
  }
  return impactSchema.parse({
    proposed,
    calculation,
    changed,
    affected,
    token,
    above_maximum_dates: above_maximum_dates.sort(),
  })
}

async function changeRecords(tx: Transaction, editor: Editor, wellId: string, change: Change) {
  let pumpId: string | undefined
  if (change.action === "create") {
    if (change.input.entity === "mud_pump") return []
    pumpId = change.input.pump_id
  } else {
    pumpId = await pumpOwner(tx, wellId, change.entity, change.entity_id)
  }
  if (!pumpId) throw new ApiError("RESOURCE_NOT_FOUND")
  return records(tx, editor, wellId, { pumpId })
}

export function preview(editor: Editor, wellId: string, change: Change) {
  return db.transaction(async (tx) => {
    await authorize(tx, editor, wellId)
    return plan(tx, editor, wellId, await changeRecords(tx, editor, wellId, change), change)
  }, readOnly)
}

export function apply(
  editor: Editor,
  wellId: string,
  { change, scope, token, proposed_id }: Confirmation,
  seconds: number,
) {
  return db.transaction(async (tx) => {
    await authorize(tx, editor, wellId, true)
    const data = await changeRecords(tx, editor, wellId, change)
    if (change.action !== "create") {
      const current = find(data, change)
      await verifyEdit(tx, editor, resource(current), change, current.version)
    }
    const impact = await plan(tx, editor, wellId, data, change, proposed_id)
    if (token !== impact.token || impact.proposed.id !== proposed_id)
      throw new ApiError("CASCADE_PREVIEW_STALE")
    const locks = []
    if (scope === "all") {
      for (const item of impact.affected) {
        const target: Target = { entity: "pump_operation", entity_id: item.operation_id }
        const lock = await acquireLock(tx, editor, target, seconds)
        if (!lock || !(await requireLock(tx, editor, target, lock.lock_id)))
          throw new ApiError("RESOURCE_LOCKED")
        locks.push({ target, id: lock.lock_id })
      }
    }
    const row = impact.proposed
    if (impact.changed) {
      if (!(await persist(tx, editor, row))) throw new ApiError("VERSION_CONFLICT")
      await recordVersion(tx, editor, resource(row), change.action, row.version, row)
    }
    // Daily rows own only status and SPM. There are no saved results to rewrite.
    for (const lock of locks)
      if (!(await releaseLock(tx, editor, lock.target, lock.id))) throw new ApiError("LOCK_EXPIRED")
    if (change.action !== "create") await finishEdit(tx, editor, resource(row), change)
    return row
  })
}
