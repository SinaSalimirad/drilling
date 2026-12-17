import { and, desc, eq, gt, lte, sql } from "drizzle-orm"
import type { Transaction } from "./index"
import { auditEvents, businessVersions, editLocks } from "./schemas/history.schema"
import type { Page, ProjectScope } from "./types/scope.type"

export type Editor = ProjectScope & { actor_id: string; session_id: string }
export type Resource = { entity: "inventory" | "project_product"; entity_id: string }
export type Operation = "create" | "update" | "delete" | "restore"

function scoped(scope: ProjectScope, target: Resource) {
  return and(
    eq(businessVersions.organization_id, scope.organization_id),
    eq(businessVersions.project_id, scope.project_id),
    eq(businessVersions.entity, target.entity),
    eq(businessVersions.entity_id, target.entity_id),
  )
}

export async function recordVersion(
  tx: Transaction,
  editor: Editor,
  target: Resource,
  operation: Operation,
  version: number,
  snapshot: unknown,
) {
  const [saved] = await tx
    .insert(businessVersions)
    .values({
      organization_id: editor.organization_id,
      project_id: editor.project_id,
      actor_id: editor.actor_id,
      ...target,
      operation,
      version,
      snapshot,
      recorded_at: sql`clock_timestamp()`,
    })
    .returning({ id: businessVersions.id })
  await tx.insert(auditEvents).values({
    version_id: saved.id,
    action: `${target.entity}.${operation}`,
    actor_id: editor.actor_id,
    recorded_at: sql`clock_timestamp()`,
  })
}

export async function readVersion(
  tx: Transaction,
  scope: ProjectScope,
  target: Resource,
  versionId: string,
) {
  const [version] = await tx
    .select()
    .from(businessVersions)
    .where(and(scoped(scope, target), eq(businessVersions.id, versionId)))
  return version
}

export async function history(tx: Transaction, scope: ProjectScope, target: Resource, page: Page) {
  const where = scoped(scope, target)
  const data = await tx
    .select()
    .from(businessVersions)
    .where(where)
    .orderBy(desc(businessVersions.version))
    .limit(page.limit)
    .offset(page.offset)
  return { data, total: await tx.$count(businessVersions, where) }
}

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
