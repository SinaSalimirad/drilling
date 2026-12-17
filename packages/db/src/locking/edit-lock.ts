import { and, eq, gt, lte, sql } from "drizzle-orm"
import type { Transaction } from "../client"
import { editLocks } from "../schemas/history.schema"
import type { Editor, Resource } from "../types/scope.type"

function owned(editor: Editor, target: Resource, lockId: string) {
  return and(
    eq(editLocks.project_id, editor.project_id),
    eq(editLocks.organization_id, editor.organization_id),
    eq(editLocks.entity, target.entity),
    eq(editLocks.entity_id, target.entity_id),
    eq(editLocks.actor_id, editor.actor_id),
    eq(editLocks.session_id, editor.session_id),
    eq(editLocks.lock_id, lockId),
    gt(editLocks.expires_at, sql`clock_timestamp()`),
  )
}

const leaseColumns = { lock_id: editLocks.lock_id, expires_at: editLocks.expires_at }

export async function acquireLock(
  tx: Transaction,
  editor: Editor,
  target: Resource,
  seconds: number,
) {
  const lease = {
    actor_id: editor.actor_id,
    session_id: editor.session_id,
    lock_id: crypto.randomUUID(),
    expires_at: sql`clock_timestamp()+make_interval(secs => ${seconds})`,
  }
  const [result] = await tx
    .insert(editLocks)
    .values({
      project_id: editor.project_id,
      organization_id: editor.organization_id,
      ...target,
      ...lease,
    })
    .onConflictDoUpdate({
      target: [editLocks.project_id, editLocks.entity, editLocks.entity_id],
      set: lease,
      setWhere: lte(editLocks.expires_at, sql`clock_timestamp()`),
    })
    .returning(leaseColumns)
  return result
}

export async function renewLock(
  tx: Transaction,
  editor: Editor,
  target: Resource,
  lockId: string,
  seconds: number,
) {
  const [result] = await tx
    .update(editLocks)
    .set({ expires_at: sql`clock_timestamp()+make_interval(secs => ${seconds})` })
    .where(owned(editor, target, lockId))
    .returning(leaseColumns)
  return result
}

export async function requireLock(
  tx: Transaction,
  editor: Editor,
  target: Resource,
  lockId: string,
) {
  const [result] = await tx
    .select(leaseColumns)
    .from(editLocks)
    .where(owned(editor, target, lockId))
    .for("update")
  return Boolean(result)
}

export async function releaseLock(
  tx: Transaction,
  editor: Editor,
  target: Resource,
  lockId: string,
) {
  const [result] = await tx
    .delete(editLocks)
    .where(owned(editor, target, lockId))
    .returning(leaseColumns)
  return Boolean(result)
}
