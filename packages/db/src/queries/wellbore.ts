import { and, desc, eq, isNull, sql } from "drizzle-orm"
import type { Transaction } from "../client"
import { businessVersions } from "../schemas/history.schema"
import { wellbores } from "../schemas/wellbore.schema"
import type { Page, ProjectScope } from "../types/scope.type"

export type WellboreRow = typeof wellbores.$inferSelect
type NewWellbore = Pick<
  WellboreRow,
  | "well_id"
  | "name"
  | "status"
  | "parent_wellbore_id"
  | "kickoff_md_unit"
  | "kickoff_md_value"
  | "kickoff_md_ft"
>

// Call after checking the project and organization of the well in this transaction.
function active(wellId: string) {
  return and(eq(wellbores.well_id, wellId), isNull(wellbores.deleted_at))
}
export async function listWellbores(tx: Transaction, wellId: string, page: Page) {
  const where = active(wellId)
  const data = await tx
    .select()
    .from(wellbores)
    .where(where)
    .orderBy(wellbores.created_at, wellbores.id)
    .limit(page.limit)
    .offset(page.offset)
  return { data, total: await tx.$count(wellbores, where) }
}

export async function recordedWellbores(
  tx: Transaction,
  scope: ProjectScope,
  wellId: string,
  asOf: string,
  page: Page,
) {
  const v = businessVersions
  // Filter deletion after selecting the last version, so an earlier live version cannot resurface.
  const latest = tx
    .selectDistinctOn([v.entity_id], {
      id: v.entity_id,
      snapshot: v.snapshot,
      operation: v.operation,
    })
    .from(v)
    .where(
      and(
        eq(v.organization_id, scope.organization_id),
        eq(v.project_id, scope.project_id),
        eq(v.entity, "wellbore"),
        sql`${v.snapshot}->>'well_id' = ${wellId.toLowerCase()}`,
        sql`${v.recorded_at} <= ${asOf}::timestamptz`,
      ),
    )
    .orderBy(v.entity_id, desc(v.version))
    .as("latest")
  const where = sql`${latest.operation} <> 'delete'`
  const data = await tx
    .select({ snapshot: latest.snapshot })
    .from(latest)
    .where(where)
    .orderBy(latest.id)
    .limit(page.limit)
    .offset(page.offset)
  return { data, total: await tx.$count(latest, where) }
}

export async function findWellbore(tx: Transaction, wellId: string, id: string, write = false) {
  const query = tx
    .select()
    .from(wellbores)
    .where(and(active(wellId), eq(wellbores.id, id)))
  const [row] = await (write ? query.for("update") : query)
  return row
}

export async function insertWellbore(tx: Transaction, input: NewWellbore) {
  const [row] = await tx.insert(wellbores).values(input).returning()
  return row
}

export async function renameWellbore(tx: Transaction, row: WellboreRow, name: string) {
  const [saved] = await tx
    .update(wellbores)
    .set({ name, version: row.version + 1 })
    .where(and(active(row.well_id), eq(wellbores.id, row.id), eq(wellbores.version, row.version)))
    .returning()
  return saved
}
