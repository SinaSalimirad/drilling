import { and, desc, eq, gt, inArray, isNull, lte, or } from "drizzle-orm"
import type { Transaction } from "../client"
import { rigAssignments as assignments, businessVersions, rigs } from "../schemas"
import type { Page, ProjectScope } from "../types/scope.type"

export async function insertRig(
  tx: Transaction,
  scope: ProjectScope,
  values: Pick<
    typeof rigs.$inferInsert,
    "name" | "type" | "water_depth" | "water_depth_unit" | "water_depth_ft"
  >,
) {
  const [rig] = await tx
    .insert(rigs)
    .values({ ...values, project_id: scope.project_id })
    .returning()
  return rig
}

export type RigRow = typeof rigs.$inferSelect
export type AssignmentRow = typeof assignments.$inferSelect
export async function listRigs(tx: Transaction, scope: ProjectScope, page: Page) {
  const filter = eq(rigs.project_id, scope.project_id)
  const data = await tx
    .select()
    .from(rigs)
    .where(filter)
    .orderBy(rigs.name, rigs.id)
    .limit(page.limit)
    .offset(page.offset)
  return { data, total: await tx.$count(rigs, filter) }
}
export async function destinationRig(tx: Transaction, scope: ProjectScope, id: string) {
  const [rig] = await tx
    .select()
    .from(rigs)
    .where(and(eq(rigs.project_id, scope.project_id), eq(rigs.id, id)))
    .for("update")
  return rig
}
export function rigInUse(tx: Transaction, id: string, start: string) {
  return tx.$count(
    assignments,
    and(
      eq(assignments.rig_id, id),
      or(isNull(assignments.effective_to), gt(assignments.effective_to, start)),
    ),
  )
}
export async function insertAssignment(
  tx: Transaction,
  values: Pick<
    typeof assignments.$inferInsert,
    "project_id" | "well_id" | "rig_id" | "effective_from" | "remarks"
  >,
) {
  const [row] = await tx.insert(assignments).values(values).returning()
  return row
}
export async function endAssignment(tx: Transaction, row: AssignmentRow, end: string) {
  const [saved] = await tx
    .update(assignments)
    .set({ effective_to: end, version: row.version + 1 })
    .where(
      and(
        eq(assignments.id, row.id),
        eq(assignments.version, row.version),
        isNull(assignments.effective_to),
      ),
    )
    .returning()
  return saved
}

function timeline(scope: ProjectScope, wellId: string) {
  return and(eq(assignments.project_id, scope.project_id), eq(assignments.well_id, wellId))
}
function joined(tx: Transaction) {
  return tx
    .select({ assignment: assignments, rig: rigs })
    .from(assignments)
    .innerJoin(rigs, eq(rigs.id, assignments.rig_id))
}
export async function findAssignment(
  tx: Transaction,
  scope: ProjectScope,
  wellId: string,
  day?: string,
) {
  const period = day
    ? and(
        lte(assignments.effective_from, day),
        or(isNull(assignments.effective_to), gt(assignments.effective_to, day)),
      )
    : isNull(assignments.effective_to)
  const [row] = await joined(tx)
    .where(and(timeline(scope, wellId), period))
    .orderBy(desc(assignments.effective_from))
    .limit(1)
  return row
}
export async function assignmentHistory(
  tx: Transaction,
  scope: ProjectScope,
  wellId: string,
  page: Page,
) {
  const where = timeline(scope, wellId)
  const data = await joined(tx)
    .where(where)
    .orderBy(desc(assignments.effective_from))
    .limit(page.limit)
    .offset(page.offset)
  const versions = await tx
    .select()
    .from(businessVersions)
    .where(
      and(
        eq(businessVersions.organization_id, scope.organization_id),
        eq(businessVersions.project_id, scope.project_id),
        eq(businessVersions.entity, "rig_assignment"),
        inArray(
          businessVersions.entity_id,
          data.map((row) => row.assignment.id),
        ),
      ),
    )
    .orderBy(desc(businessVersions.version))
  return { data, versions, total: await tx.$count(assignments, where) }
}
