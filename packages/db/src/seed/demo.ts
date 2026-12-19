import { and, eq, isNull, sql } from "drizzle-orm"
import type { Transaction } from "../client"
import { type Editor, recordVersion } from "../history"
import {
  businessVersions,
  members,
  organizations,
  projects,
  rigs,
  sections,
  wells,
} from "../schemas"

const firstWell = "DMR Demo · SF-024"

export async function prepareDemo(tx: Transaction, editor: Editor) {
  const { organization_id, project_id, actor_id } = editor
  await tx
    .insert(organizations)
    .values({ id: organization_id, name: "DMR Demo" })
    .onConflictDoNothing({ target: organizations.id })
  const [created] = await tx
    .insert(projects)
    .values({ id: project_id, organization_id, name: "DMR Demo Project" })
    .onConflictDoNothing({ target: projects.id })
    .returning()
  // Serialize seed runs for this project. The original snapshot survives later edits.
  const [project] = await tx
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(
        isNull(projects.deleted_at),
        eq(projects.id, project_id),
        eq(projects.organization_id, organization_id),
      ),
    )
    .for("update")
  if (!project) throw new Error("Project scope mismatch")
  if (created)
    await recordVersion(
      tx,
      editor,
      { entity: "project", entity_id: project_id },
      "create",
      1,
      created,
    )
  const [seeded] = await tx
    .select({ id: businessVersions.id })
    .from(businessVersions)
    .where(
      and(
        eq(businessVersions.organization_id, organization_id),
        eq(businessVersions.project_id, project_id),
        eq(businessVersions.entity, "well"),
        eq(businessVersions.version, 1),
        sql`${businessVersions.snapshot}->>'name' = ${firstWell}`,
      ),
    )
    .limit(1)
  if (seeded) return null

  await tx
    .insert(members)
    .values({
      id: actor_id,
      organization_id,
      username: `dmr_demo_${actor_id}`,
      full_name: "DMR Demo Operator",
    })
    .onConflictDoNothing({ target: members.id })
  const [actor] = await tx
    .select({ id: members.id })
    .from(members)
    .where(and(eq(members.id, actor_id), eq(members.organization_id, organization_id)))
  if (!actor) throw new Error("Operator scope mismatch")

  async function addWell(
    rigName: string,
    input: Pick<typeof wells.$inferInsert, "name" | "type" | "designation">,
  ) {
    const [rig] = await tx
      .insert(rigs)
      .values({ project_id, name: rigName, type: "onshore" })
      .returning()
    const [well] = await tx
      .insert(wells)
      .values({ ...input, project_id, rig_id: rig.id })
      .returning()
    await recordVersion(tx, editor, { entity: "well", entity_id: well.id }, "create", 1, well)
    const [surface, intermediate, production] = await tx
      .insert(sections)
      .values(["Surface", "Intermediate", "Production"].map((name) => ({ well_id: well.id, name })))
      .returning()
    return {
      id: well.id,
      surface,
      intermediate,
      production,
    }
  }
  const directional = await addWell("DMR Demo Rig 01", {
    name: firstWell,
    type: "directional",
    designation: "development",
  })
  const vertical = await addWell("DMR Demo Rig 02", {
    name: "DMR Demo · SF-025",
    type: "vertical",
    designation: "exploration",
  })
  return { directional, vertical }
}
