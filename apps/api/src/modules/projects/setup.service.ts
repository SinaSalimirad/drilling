import { leaseResponseSchema, type WriteGuard } from "@drilling/contracts/editing"
import { type SetupEdit, type SetupParams, setupResult } from "@drilling/contracts/projects"
import { db, type Transaction } from "@drilling/db"
import {
  acquireLock,
  type Editor,
  recordVersion,
  releaseLock,
  renewLock,
} from "@drilling/db/history"
import {
  changeProject,
  changeWell,
  projectInUse,
  setupRecord,
  wellInUse,
} from "@drilling/db/projects"
import { ApiError } from "../../errors/api-error"
import { finishEdit, verifyEdit } from "../../shared/editing"

type Operator = Omit<Editor, "project_id">
async function resolve(tx: Transaction, operator: Operator, p: SetupParams) {
  const editor = { ...operator, project_id: p.project_id }
  const row = await setupRecord(tx, editor, p.entity === "well" ? p.entity_id : undefined)
  if (!row || row.id !== p.entity_id.toLowerCase()) throw new ApiError("RESOURCE_NOT_FOUND")
  return { editor, row, target: { entity: p.entity, entity_id: row.id } }
}
export function setupLease(operator: Operator, p: SetupParams, id?: string) {
  return db.transaction(async (tx) => {
    const { editor, target } = await resolve(tx, operator, p)
    const lock = id
      ? await renewLock(tx, editor, target, id, 300)
      : await acquireLock(tx, editor, target, 300)
    if (!lock) throw new ApiError(id ? "LOCK_EXPIRED" : "RESOURCE_LOCKED")
    return leaseResponseSchema.parse({
      lock_id: lock.lock_id,
      expires_at: lock.expires_at.toISOString(),
    })
  })
}
export function cancelSetup(operator: Operator, p: SetupParams, id: string) {
  return db.transaction(async (tx) => {
    const { editor, target } = await resolve(tx, operator, p)
    if (!(await releaseLock(tx, editor, target, id))) throw new ApiError("LOCK_EXPIRED")
    return { released: true }
  })
}

export function changeSetup(operator: Operator, p: SetupParams, body: SetupEdit | WriteGuard) {
  return db.transaction(async (tx) => {
    const { editor, row, target } = await resolve(tx, operator, p)
    await verifyEdit(tx, editor, target, body, row.version)
    const edit = "entity" in body ? body : null
    const removal = { deleted_at: new Date(), deleted_by: editor.actor_id }
    let saved = row
    if ("project_id" in row) {
      if (edit && edit.entity !== "well") throw new ApiError("INVALID_INPUT")
      if (!edit && (row.rig_id || (await wellInUse(tx, row.id)))) throw new ApiError("SETUP_IN_USE")
      if (
        !edit ||
        row.name !== edit.input.name ||
        row.type !== edit.input.type ||
        row.designation !== edit.input.designation
      )
        saved = await changeWell(tx, row, edit?.input ?? removal)
    } else {
      if (edit && edit.entity !== "project") throw new ApiError("INVALID_INPUT")
      if (!edit && (await projectInUse(tx, row.id))) throw new ApiError("SETUP_IN_USE")
      if (!edit || row.name !== edit.input.name)
        saved = await changeProject(tx, row, edit?.input ?? removal)
    }
    if (!saved) throw new ApiError("VERSION_CONFLICT")
    if (saved.version !== row.version)
      await recordVersion(tx, editor, target, edit ? "update" : "delete", saved.version, saved)
    await finishEdit(tx, editor, target, body)
    return setupResult.parse({ id: saved.id, version: saved.version, deleted: !!saved.deleted_at })
  })
}
