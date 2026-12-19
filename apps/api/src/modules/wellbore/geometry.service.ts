import { createHmac, randomBytes } from "node:crypto"
import { isDeepStrictEqual } from "node:util"
import { leaseResponseSchema } from "@drilling/contracts/editing"
import {
  type GeometryChange,
  type GeometryConfirmation,
  geometryHistory,
  geometryImpact,
  geometryRecord,
} from "@drilling/contracts/geometry"
import { db, type Transaction } from "@drilling/db"
import { findGeometry } from "@drilling/db/geometry"
import {
  acquireLock,
  type Editor,
  history,
  readVersion,
  recordVersion,
  releaseLock,
  renewLock,
} from "@drilling/db/history"
import type { WellboreRow } from "@drilling/db/wellbore"
import { ApiError } from "../../errors/api-error"
import { finishEdit, verifyEdit } from "../../shared/editing"
import { pagination } from "../../shared/pagination"
import { canonical, persist, present } from "./geometry-records"
import { requireBore } from "./wellbore.service"

const readOnly = { isolationLevel: "repeatable read", accessMode: "read only" } as const
const previewKey = randomBytes(32)
type Owner = { well_id: string; wellbore_id: string }
type Item = Owner & { geometry_id: string }
const resource = (entity_id: string) => ({ entity: "wellbore_geometry", entity_id }) as const

async function current(tx: Transaction, boreId: string, id: string) {
  const row = await findGeometry(tx, boreId, id)
  if (!row) throw new ApiError("RESOURCE_NOT_FOUND")
  return present(row)
}
async function target(tx: Transaction, editor: Editor, p: Item, write = false) {
  const bore = await requireBore(tx, editor, p.well_id, p.wellbore_id, write)
  return resource((await current(tx, bore.id, p.geometry_id)).id)
}
export function geometryVersions(editor: Editor, p: Item, query: Parameters<typeof pagination>[0]) {
  return db.transaction(async (tx) => {
    const page = pagination(query)
    const result = await history(tx, editor, await target(tx, editor, p), page)
    return geometryHistory.parse({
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
export function geometryLease(editor: Editor, p: Item, seconds: number, id?: string) {
  return db.transaction(async (tx) => {
    const item = await target(tx, editor, p, true)
    const lease = id
      ? await renewLock(tx, editor, item, id, seconds)
      : await acquireLock(tx, editor, item, seconds)
    if (!lease) throw new ApiError(id ? "LOCK_EXPIRED" : "RESOURCE_LOCKED")
    return leaseResponseSchema.parse({
      lock_id: lease.lock_id,
      expires_at: lease.expires_at.toISOString(),
    })
  })
}
export function cancelGeometryLease(editor: Editor, p: Item, id: string) {
  return db.transaction(async (tx) => {
    if (!(await releaseLock(tx, editor, await target(tx, editor, p, true), id)))
      throw new ApiError("LOCK_EXPIRED")
    return { released: true }
  })
}

async function propose(
  tx: Transaction,
  editor: Editor,
  bore: WellboreRow,
  change: GeometryChange,
  id?: string,
) {
  if (change.action === "create")
    return geometryRecord.parse({
      ...canonical(change.input),
      well_id: bore.well_id,
      wellbore_id: bore.id,
      id: id ?? crypto.randomUUID(),
      version: 1,
      deleted: false,
    })
  const original = await current(tx, bore.id, change.geometry_id)
  const item = resource(original.id)
  await verifyEdit(tx, editor, item, change, original.version)
  if (original.deleted && change.action !== "restore") throw new ApiError("RESOURCE_NOT_FOUND")
  let next = original
  if (change.action === "restore") {
    const source = await readVersion(tx, editor, item, change.version_id)
    if (!source || source.operation === "delete") throw new ApiError("RESOURCE_NOT_FOUND")
    next = { ...geometryRecord.parse(source.snapshot), version: original.version }
  } else if (change.action === "delete") next = { ...original, deleted: true }
  else next = { ...original, ...canonical(change.input) }
  if (
    next.id !== original.id ||
    next.well_id !== bore.well_id ||
    next.wellbore_id !== bore.id ||
    next.layer !== original.layer ||
    next.kind !== original.kind
  )
    throw new ApiError("INVALID_INPUT")
  return isDeepStrictEqual(original, next) ? original : { ...next, version: original.version + 1 }
}
async function plan(
  tx: Transaction,
  editor: Editor,
  p: Owner,
  change: GeometryChange,
  confirmation?: GeometryConfirmation,
) {
  const bore = await requireBore(tx, editor, p.well_id, p.wellbore_id, !!confirmation)
  const proposed = await propose(tx, editor, bore, change, confirmation?.proposed_id)
  const changed = change.action === "create" || proposed.version !== change.expected_version
  const token = createHmac("sha256", previewKey)
    .update(JSON.stringify([editor, bore.version, change, proposed]))
    .digest("hex")
  return geometryImpact.parse({
    proposed,
    changed,
    token,
    branch_unverified: bore.parent_wellbore_id !== null,
  })
}
export function previewGeometry(editor: Editor, p: Owner, change: GeometryChange) {
  return db.transaction((tx) => plan(tx, editor, p, change), { isolationLevel: "repeatable read" })
}
export function applyGeometry(editor: Editor, p: Owner, confirmation: GeometryConfirmation) {
  return db.transaction(async (tx) => {
    const { change, proposed_id } = confirmation
    const { proposed, changed, token } = await plan(tx, editor, p, change, confirmation)
    if (token !== confirmation.token || proposed.id !== proposed_id)
      throw new ApiError("CASCADE_PREVIEW_STALE")
    const item = resource(proposed.id)
    if (changed) {
      await persist(tx, editor, proposed)
      await recordVersion(tx, editor, item, change.action, proposed.version, proposed)
    }
    if (change.action !== "create") await finishEdit(tx, editor, item, change)
    return proposed
  })
}
