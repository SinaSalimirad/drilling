import { and, desc, eq, sql } from "drizzle-orm"
import type { Transaction } from "../client"
import { auditEvents, businessVersions } from "../schemas/history.schema"
import type { Editor, Page, ProjectScope, Resource } from "../types/scope.type"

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
    .select({
      id: businessVersions.id,
      actor_id: businessVersions.actor_id,
      operation: businessVersions.operation,
      snapshot: businessVersions.snapshot,
      recorded_at: businessVersions.recorded_at,
      // Preserve the exact inclusive boundary for recorded_as_of queries.
      recorded_at_utc: sql<string>`to_char(${businessVersions.recorded_at} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    })
    .from(businessVersions)
    .where(where)
    .orderBy(desc(businessVersions.version))
    .limit(page.limit)
    .offset(page.offset)
  return { data, total: await tx.$count(businessVersions, where) }
}
