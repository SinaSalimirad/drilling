import type { Preferences, Scope } from "@drilling/units"
import { and, eq, isNull, or } from "drizzle-orm"
import type { Transaction } from "../client"
import { projects, unitPreferences as table } from "../schemas"
import type { ProjectScope } from "../types/scope.type"

export async function lockPreferenceProject(tx: Transaction, owner: ProjectScope) {
  const [project] = await tx
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(eq(projects.id, owner.project_id), eq(projects.organization_id, owner.organization_id)),
    )
    .for("update")
  return project
}

function owned(owner: ProjectScope) {
  return and(
    eq(table.organization_id, owner.organization_id),
    eq(table.project_id, owner.project_id),
  )
}

export function preferenceRows(tx: Transaction, owner: ProjectScope, wellId: string | null) {
  return tx
    .select()
    .from(table)
    .where(
      and(owned(owner), or(isNull(table.well_id), wellId ? eq(table.well_id, wellId) : undefined)),
    )
}

export async function writePreferences(
  tx: Transaction,
  owner: ProjectScope,
  scope: Scope,
  wellId: string | null,
  preferences: Preferences,
  version: number,
) {
  const module = scope === "geometry" || scope === "pumps" ? scope : null
  const values = { ...preferences, version: version + 1 }
  if (version === 0) {
    await tx.insert(table).values({
      ...values,
      organization_id: owner.organization_id,
      project_id: owner.project_id,
      well_id: wellId,
      module,
    })
    return true
  }
  const [saved] = await tx
    .update(table)
    .set(values)
    .where(
      and(
        owned(owner),
        wellId ? eq(table.well_id, wellId) : isNull(table.well_id),
        module ? eq(table.module, module) : isNull(table.module),
        eq(table.version, version),
      ),
    )
    .returning({ id: table.id })
  return !!saved
}
