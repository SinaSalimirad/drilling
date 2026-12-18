import { and, desc, eq } from "drizzle-orm"
import type { Transaction } from "../client"
import { projects } from "../schemas/project.schema"
import { wells } from "../schemas/well.schema"
import type { Page, ProjectScope } from "../types/scope.type"

export async function listProjects(tx: Transaction, organizationId: string, page: Page) {
  const filter = eq(projects.organization_id, organizationId)
  const total = await tx.$count(projects, filter)
  const data = await tx
    .select({ id: projects.id, name: projects.name })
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

export async function findProject(tx: Transaction, scope: ProjectScope, lock = false) {
  const query = tx
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(
      and(eq(projects.id, scope.project_id), eq(projects.organization_id, scope.organization_id)),
    )
  const [project] = await (lock ? query.for("share") : query)
  return project
}

export async function listWells(tx: Transaction, scope: ProjectScope, page: Page) {
  const filter = eq(wells.project_id, scope.project_id)
  const total = await tx.$count(wells, filter)
  const data = await tx
    .select({
      id: wells.id,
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
        eq(wells.id, wellId),
        eq(projects.id, scope.project_id),
        eq(projects.organization_id, scope.organization_id),
      ),
    )
  // Writers acquire this row first. Under READ COMMITTED later statements see prior commits.
  const [well] = await (write ? query.for("update", { of: wells }) : query)
  return well
}
