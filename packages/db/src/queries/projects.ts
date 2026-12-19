import { and, desc, eq, isNull } from "drizzle-orm"
import type { DB, Transaction } from "../client"
import {
  mudPumps,
  productMetaData,
  rigAssignments,
  rigs,
  sections,
  unitPreferences,
  wellbores,
} from "../schemas"
import { projects } from "../schemas/project.schema"
import { wells } from "../schemas/well.schema"
import type { Page, ProjectScope } from "../types/scope.type"

export async function listProjects(tx: Transaction, organizationId: string, page: Page) {
  const filter = and(eq(projects.organization_id, organizationId), isNull(projects.deleted_at))
  const total = await tx.$count(projects, filter)
  const data = await tx
    .select({ id: projects.id, name: projects.name, version: projects.version })
    .from(projects)
    .where(filter)
    .orderBy(desc(projects.created_at), projects.id)
    .limit(page.limit)
    .offset(page.offset)
  return { total, data }
}

export async function insertProject(tx: Transaction, organizationId: string, name: string) {
  const [project] = await tx
    .insert(projects)
    .values({ organization_id: organizationId, name })
    .returning()
  return project
}

export async function findProject(tx: DB | Transaction, scope: ProjectScope, lock = false) {
  const query = tx
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(
      and(
        isNull(projects.deleted_at),
        eq(projects.id, scope.project_id),
        eq(projects.organization_id, scope.organization_id),
      ),
    )
  const [project] = await (lock ? query.for("share") : query)
  return project
}

export async function listWells(tx: Transaction, scope: ProjectScope, page: Page) {
  const filter = and(eq(wells.project_id, scope.project_id), isNull(wells.deleted_at))
  const total = await tx.$count(wells, filter)
  const data = await tx
    .select({
      id: wells.id,
      version: wells.version,
      project_id: wells.project_id,
      name: wells.name,
      type: wells.type,
      designation: wells.designation,
    })
    .from(wells)
    .where(filter)
    .orderBy(desc(wells.created_at), wells.id)
    .limit(page.limit)
    .offset(page.offset)
  return { total, data }
}

export async function insertWell(
  tx: Transaction,
  scope: ProjectScope,
  input: Pick<typeof wells.$inferInsert, "name" | "type" | "designation">,
) {
  const [well] = await tx
    .insert(wells)
    .values({
      project_id: scope.project_id,
      name: input.name,
      type: input.type,
      designation: input.designation,
    })
    .returning()
  return well
}

export async function findWell(
  tx: Transaction,
  scope: ProjectScope,
  wellId: string,
  write = false,
) {
  const query = tx
    .select({ id: wells.id })
    .from(wells)
    .innerJoin(projects, eq(wells.project_id, projects.id))
    .where(
      and(
        isNull(wells.deleted_at),
        isNull(projects.deleted_at),
        eq(wells.id, wellId),
        eq(projects.id, scope.project_id),
        eq(projects.organization_id, scope.organization_id),
      ),
    )
  // Writers acquire this row first. Under READ COMMITTED later statements see prior commits.
  const [well] = await (write ? query.for("update", { of: wells }) : query)
  return well
}

// Lock the project first so setup changes serialize with preference and child creation.
export async function setupRecord(tx: Transaction, scope: ProjectScope, wellId?: string) {
  const [project] = await tx
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.organization_id, scope.organization_id),
        eq(projects.id, scope.project_id),
        isNull(projects.deleted_at),
      ),
    )
    .for("update")
  if (!project || !wellId) return project
  const [well] = await tx
    .select()
    .from(wells)
    .where(and(eq(wells.project_id, project.id), eq(wells.id, wellId), isNull(wells.deleted_at)))
    .for("update")
  return well
}
export async function projectInUse(tx: Transaction, id: string) {
  return Boolean(
    (await tx.$count(wells, eq(wells.project_id, id))) ||
      (await tx.$count(rigs, eq(rigs.project_id, id))) ||
      (await tx.$count(productMetaData, eq(productMetaData.project_id, id))) ||
      (await tx.$count(unitPreferences, eq(unitPreferences.project_id, id))),
  )
}
export async function wellInUse(tx: Transaction, id: string) {
  return Boolean(
    (await tx.$count(rigAssignments, eq(rigAssignments.well_id, id))) ||
      (await tx.$count(sections, eq(sections.well_id, id))) ||
      (await tx.$count(wellbores, eq(wellbores.well_id, id))) ||
      (await tx.$count(mudPumps, eq(mudPumps.well_id, id))) ||
      (await tx.$count(unitPreferences, eq(unitPreferences.well_id, id))),
  )
}
type Removal = { deleted_at: Date; deleted_by: string }
export async function changeProject(
  tx: Transaction,
  row: typeof projects.$inferSelect,
  values: { name: string } | Removal,
) {
  const [saved] = await tx
    .update(projects)
    .set({ ...values, version: row.version + 1 })
    .where(
      and(eq(projects.id, row.id), eq(projects.version, row.version), isNull(projects.deleted_at)),
    )
    .returning()
  return saved
}
export async function changeWell(
  tx: Transaction,
  row: typeof wells.$inferSelect,
  values: Pick<typeof wells.$inferSelect, "name" | "type" | "designation"> | Removal,
) {
  const [saved] = await tx
    .update(wells)
    .set({ ...values, version: row.version + 1 })
    .where(and(eq(wells.id, row.id), eq(wells.version, row.version), isNull(wells.deleted_at)))
    .returning()
  return saved
}
export * from "./rigs"
