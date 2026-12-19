import { and, desc, eq, inArray, sql } from "drizzle-orm"
import type { Transaction } from "../client"
import { geometry as g, businessVersions as v } from "../schemas"
import type { ProjectScope } from "../types/scope.type"

export type GeometryRow = typeof g.$inferSelect
export function geometryRows(tx: Transaction, wellId: string, owners: string[]) {
  return tx
    .select()
    .from(g)
    .where(and(eq(g.well_id, wellId), inArray(g.wellbore_id, owners)))
    .orderBy(g.id)
}
export async function findGeometry(tx: Transaction, boreId: string, id: string) {
  const [row] = await tx
    .select()
    .from(g)
    .where(and(eq(g.wellbore_id, boreId), eq(g.id, id)))
  return row
}
export async function saveGeometry(tx: Transaction, row: typeof g.$inferInsert) {
  if (!row.id || !row.version) throw new Error("Missing geometry version")
  const result =
    row.version === 1
      ? await tx.insert(g).values(row).returning({ id: g.id })
      : await tx
          .update(g)
          .set(row)
          .where(
            and(
              eq(g.id, row.id),
              eq(g.wellbore_id, row.wellbore_id),
              eq(g.version, row.version - 1),
            ),
          )
          .returning({ id: g.id })
  return result.length === 1
}

// Resolve the last recorded version before filtering out tombstones.
export function recordedPath(
  tx: Transaction,
  scope: ProjectScope,
  wellId: string,
  owners: string[],
  at: string,
) {
  return tx
    .selectDistinctOn([v.entity, v.entity_id], { entity: v.entity, snapshot: v.snapshot })
    .from(v)
    .where(
      and(
        eq(v.organization_id, scope.organization_id),
        eq(v.project_id, scope.project_id),
        sql`${v.recorded_at} <= ${at}::timestamptz`,
        sql`${v.snapshot}->>'well_id' = ${wellId}`,
        sql`((${v.entity}='wellbore' and ${inArray(v.entity_id, owners)}) or
 (${v.entity}='wellbore_geometry' and ${inArray(sql`${v.snapshot}->>'wellbore_id'`, owners)}))`,
      ),
    )
    .orderBy(v.entity, v.entity_id, desc(v.version))
}
