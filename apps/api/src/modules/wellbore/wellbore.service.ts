import { leaseResponseSchema } from "@drilling/contracts/editing"
import {
  type CreateWellbore,
  type pageQuery,
  type Rename,
  type Restore,
  type Wellbore,
  wellboreHistorySchema,
  wellborePageSchema,
  type wellboreQuery,
  wellboreSchema,
} from "@drilling/contracts/wellbore"
import { type DB, db, type Transaction } from "@drilling/db"
import {
  acquireLock,
  type Editor,
  history,
  type Resource,
  readVersion,
  recordVersion,
  releaseLock,
  renewLock,
} from "@drilling/db/history"
import { findWell } from "@drilling/db/projects"
import {
  findWellbore,
  insertWellbore,
  listWellbores,
  recordedWellbores,
  renameWellbore,
  type WellboreRow,
} from "@drilling/db/wellbore"
import { measuredDepthFeet } from "@drilling/units/depth"
import type { z } from "zod"
import { ApiError } from "../../errors/api-error"
import { finishEdit, verifyEdit } from "../../shared/editing"
import { pagination } from "../../shared/pagination"

const readOnly = { isolationLevel: "repeatable read", accessMode: "read only" } as const
function target(id: string): Resource {
  return { entity: "wellbore", entity_id: id }
}

function present(row: WellboreRow): Wellbore {
  return wellboreSchema.parse({
    id: row.id,
    well_id: row.well_id,
    name: row.name,
    status: row.status,
    version: row.version,
    parent_wellbore_id: row.parent_wellbore_id,
    kickoff_md:
      row.kickoff_md_value === null
        ? null
        : { value: row.kickoff_md_value, unit: row.kickoff_md_unit },
    kickoff_md_ft: row.kickoff_md_ft,
    parent_extent_check: row.parent_wellbore_id === null ? "not_applicable" : "unverified",
  })
}

async function requireWell(tx: Transaction, editor: Editor, wellId: string, write = false) {
  const well = await findWell(tx, editor, wellId, write)
  if (!well) throw new ApiError("RESOURCE_NOT_FOUND")
  return well.id
}
export async function requireBore(
  tx: Transaction,
  editor: Editor,
  wellId: string,
  id: string,
  write = false,
) {
  await requireWell(tx, editor, wellId, write)
  const row = await findWellbore(tx, wellId, id, write)
  if (!row) throw new ApiError("RESOURCE_NOT_FOUND")
  return row
}

export function hierarchy(editor: Editor, wellId: string, query: z.infer<typeof wellboreQuery>) {
  const page = pagination(query)
  return db.transaction(async (tx) => {
    const id = await requireWell(tx, editor, wellId)
    if (query.recorded_as_of) {
      const { data, total } = await recordedWellbores(tx, editor, id, query.recorded_as_of, page)
      return wellborePageSchema.parse({
        ...page.info(total),
        data: data.map((row) => row.snapshot),
      })
    }
    const { data, total } = await listWellbores(tx, id, page)
    return wellborePageSchema.parse({ ...page.info(total), data: data.map(present) })
  }, readOnly)
}

export function getWellbore(editor: Editor, wellId: string, id: string) {
  return db.transaction(async (tx) => present(await requireBore(tx, editor, wellId, id)), readOnly)
}

export function createWellbore(
  editor: Editor,
  wellId: string,
  input: CreateWellbore,
  executor: DB | Transaction = db,
) {
  return executor.transaction(async (tx) => {
    const well = await requireWell(tx, editor, wellId, true)
    const md = input.kickoff_md
    const ft = md === null ? null : measuredDepthFeet(md.value, md.unit)
    // New IDs are server-generated and only existing nodes can be parents. No reparenting.
    if (input.parent_wellbore_id !== null) {
      const parent = await findWellbore(tx, well, input.parent_wellbore_id)
      if (!parent) throw new ApiError("RESOURCE_NOT_FOUND")
      if (ft === null || ft < (parent.kickoff_md_ft ?? 0))
        throw new ApiError("INVALID_INPUT", [
          {
            path: ["kickoff_md", "value"],
            message: "Kickoff MD cannot precede the parent kickoff.",
          },
        ])
    }
    const saved = present(
      await insertWellbore(tx, {
        well_id: well,
        name: input.name,
        status: input.status,
        parent_wellbore_id: input.parent_wellbore_id,
        kickoff_md_value: md?.value ?? null,
        kickoff_md_unit: md?.unit ?? null,
        kickoff_md_ft: ft,
      }),
    )
    await recordVersion(tx, editor, target(saved.id), "create", saved.version, saved)
    return saved
  })
}

export function wellboreHistory(
  editor: Editor,
  wellId: string,
  id: string,
  query: z.infer<typeof pageQuery>,
) {
  const page = pagination(query)
  return db.transaction(async (tx) => {
    const row = await requireBore(tx, editor, wellId, id)
    const { data, total } = await history(tx, editor, target(row.id), page)
    return wellboreHistorySchema.parse({
      ...page.info(total),
      data: data.map((v) => ({
        version_id: v.id,
        actor_id: v.actor_id,
        recorded_at: v.recorded_at_utc,
        operation: v.operation,
        snapshot: v.snapshot,
      })),
    })
  }, readOnly)
}

export function changeName(
  editor: Editor,
  wellId: string,
  id: string,
  input: Rename | Restore,
  executor: DB | Transaction = db,
) {
  return executor.transaction(async (tx) => {
    const row = await requireBore(tx, editor, wellId, id, true)
    const resource = target(row.id)
    await verifyEdit(tx, editor, resource, input, row.version)
    let name: string
    if ("version_id" in input) {
      const version = await readVersion(tx, editor, resource, input.version_id)
      if (!version || version.operation === "delete") throw new ApiError("RESOURCE_NOT_FOUND")
      const snapshot = wellboreSchema.parse(version.snapshot)
      if (
        snapshot.id !== row.id ||
        snapshot.well_id !== row.well_id ||
        snapshot.parent_wellbore_id !== row.parent_wellbore_id ||
        snapshot.status !== row.status ||
        snapshot.kickoff_md_ft !== row.kickoff_md_ft
      )
        throw new ApiError("VERSION_CONFLICT")
      name = snapshot.name
    } else name = input.name
    let result = present(row)
    if (name !== row.name) {
      const updated = await renameWellbore(tx, row, name)
      if (!updated) throw new ApiError("VERSION_CONFLICT")
      result = present(updated)
      await recordVersion(
        tx,
        editor,
        resource,
        "version_id" in input ? "restore" : "update",
        result.version,
        result,
      )
    }
    await finishEdit(tx, editor, resource, input)
    return result
  })
}

type Lease = { action: "acquire" } | { action: "renew"; lock_id: string }
export function editLease(
  editor: Editor,
  wellId: string,
  id: string,
  operation: Lease,
  seconds: number,
) {
  return db.transaction(async (tx) => {
    const row = await requireBore(tx, editor, wellId, id, true)
    const resource = target(row.id)
    const lease =
      operation.action === "acquire"
        ? await acquireLock(tx, editor, resource, seconds)
        : await renewLock(tx, editor, resource, operation.lock_id, seconds)
    if (!lease)
      throw new ApiError(operation.action === "acquire" ? "RESOURCE_LOCKED" : "LOCK_EXPIRED")
    return leaseResponseSchema.parse({
      lock_id: lease.lock_id,
      expires_at: lease.expires_at.toISOString(),
    })
  })
}

export function cancelLease(editor: Editor, wellId: string, id: string, lockId: string) {
  return db.transaction(async (tx) => {
    const row = await requireBore(tx, editor, wellId, id, true)
    if (!(await releaseLock(tx, editor, target(row.id), lockId))) throw new ApiError("LOCK_EXPIRED")
    return { released: true }
  })
}
