import { and, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm"
import type { Transaction } from "../client"
import {
  mudPumps,
  pumpConfigurations,
  pumpOperations,
  businessVersions as versions,
} from "../schemas"
import type { ProjectScope } from "../types/scope.type"

// The caller authorizes the well first. Include tombstones for history and restoration.
export async function pumpRows(tx: Transaction, wellId: string, day?: string, pumpId?: string) {
  const pumps = await tx
    .select()
    .from(mudPumps)
    .where(and(eq(mudPumps.well_id, wellId), pumpId ? eq(mudPumps.id, pumpId) : undefined))
  const ids = pumps.map((p) => p.id)
  const configurations = await tx
    .select()
    .from(pumpConfigurations)
    .where(inArray(pumpConfigurations.pump_id, ids))
  const o = pumpOperations
  const operations = await tx
    .select()
    .from(o)
    .where(and(inArray(o.pump_id, ids), day ? eq(o.operational_date, day) : undefined))
  if (day && pumps.length && !operations.some((r) => !r.deleted_at)) {
    // Fetch only the most recent complete set for the count exception.
    const live = pumps.filter((r) => !r.deleted_at).map((p) => p.id)
    const previous = tx
      .select({ day: o.operational_date })
      .from(o)
      .where(and(inArray(o.pump_id, live), isNull(o.deleted_at), lt(o.operational_date, day)))
      .groupBy(o.operational_date)
      .having(sql`count(*) = ${live.length}`)
      .orderBy(desc(o.operational_date))
      .limit(1)
    const prior = await tx
      .select()
      .from(o)
      .where(
        and(inArray(o.pump_id, live), isNull(o.deleted_at), inArray(o.operational_date, previous)),
      )
    operations.push(...prior)
  }
  return { pumps, configurations, operations }
}

export function recordedPumps(tx: Transaction, scope: ProjectScope, wellId: string, asOf: string) {
  return tx
    .selectDistinctOn([versions.entity, versions.entity_id], { snapshot: versions.snapshot })
    .from(versions)
    .where(
      and(
        eq(versions.organization_id, scope.organization_id),
        eq(versions.project_id, scope.project_id),
        inArray(versions.entity, ["mud_pump", "pump_configuration", "pump_operation"]),
        sql`${versions.snapshot}->>'well_id' = ${wellId}`,
        sql`${versions.recorded_at} <= ${asOf}::timestamptz`,
      ),
    )
    .orderBy(versions.entity, versions.entity_id, desc(versions.version))
}

export async function savePump(tx: Transaction, row: typeof mudPumps.$inferInsert) {
  if (!row.id || !row.version) throw new Error("Missing versioned identity")
  const saved =
    row.version === 1
      ? await tx.insert(mudPumps).values(row).returning({ id: mudPumps.id })
      : await tx
          .update(mudPumps)
          .set(row)
          .where(and(eq(mudPumps.id, row.id), eq(mudPumps.version, row.version - 1)))
          .returning({ id: mudPumps.id })
  return saved.length === 1
}

export async function saveConfiguration(
  tx: Transaction,
  row: typeof pumpConfigurations.$inferInsert,
) {
  if (!row.id || !row.version) throw new Error("Missing versioned identity")
  const saved =
    row.version === 1
      ? await tx.insert(pumpConfigurations).values(row).returning({ id: pumpConfigurations.id })
      : await tx
          .update(pumpConfigurations)
          .set(row)
          .where(
            and(eq(pumpConfigurations.id, row.id), eq(pumpConfigurations.version, row.version - 1)),
          )
          .returning({ id: pumpConfigurations.id })
  return saved.length === 1
}

export async function saveOperation(tx: Transaction, row: typeof pumpOperations.$inferInsert) {
  if (!row.id || !row.version) throw new Error("Missing versioned identity")
  const saved =
    row.version === 1
      ? await tx.insert(pumpOperations).values(row).returning({ id: pumpOperations.id })
      : await tx
          .update(pumpOperations)
          .set(row)
          .where(and(eq(pumpOperations.id, row.id), eq(pumpOperations.version, row.version - 1)))
          .returning({ id: pumpOperations.id })
  return saved.length === 1
}

// A lease or history lookup only needs the owner, never the full operation timeline.
export async function pumpOwner(
  tx: Transaction,
  wellId: string,
  entity: "mud_pump" | "pump_configuration" | "pump_operation",
  id: string,
) {
  const owned = eq(mudPumps.well_id, wellId)
  if (entity === "mud_pump")
    return (await tx.$count(mudPumps, and(owned, eq(mudPumps.id, id)))) === 1 ? id : undefined
  const child = entity === "pump_configuration" ? pumpConfigurations : pumpOperations
  const [row] = await tx
    .select({ id: child.pump_id })
    .from(child)
    .innerJoin(mudPumps, eq(child.pump_id, mudPumps.id))
    .where(and(owned, eq(child.id, id)))
  return row?.id
}
