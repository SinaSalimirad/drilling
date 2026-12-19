import { writeGuardSchema } from "../editing.contract"
import { pageInfo, pageQuery } from "../page.contract"

export { pageQuery }

import { WELL_DESIGNATIONS, WELL_TYPES } from "@drilling/constants/well"
import { z } from "zod"

const name = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .refine((v) => !v.includes("\0"))
export const createProjectSchema = z.strictObject({ name })
export const createWellSchema = z.strictObject({
  name,
  type: z.enum(WELL_TYPES),
  designation: z.enum(WELL_DESIGNATIONS).nullable(),
})
export const projectParams = z.strictObject({ project_id: z.uuid() })
export const projectSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  version: z.int32().positive(),
})
export const wellSchema = projectSchema.extend({
  ...projectParams.shape,
  type: createWellSchema.shape.type,
  designation: createWellSchema.shape.designation,
})
export type CreateProject = z.infer<typeof createProjectSchema>
export type CreateWell = z.infer<typeof createWellSchema>
export type Project = z.infer<typeof projectSchema>
export type Well = z.infer<typeof wellSchema>

export const projectPageSchema = z.strictObject({ ...pageInfo, data: z.array(projectSchema) })
export const wellPageSchema = z.strictObject({ ...pageInfo, data: z.array(wellSchema) })

export const setupParams = projectParams.extend({
  entity: z.enum(["project", "well"]),
  entity_id: z.uuid(),
})
export type SetupParams = z.infer<typeof setupParams>
export const setupEdit = z.discriminatedUnion("entity", [
  writeGuardSchema.extend({ entity: z.literal("project"), input: createProjectSchema }),
  writeGuardSchema.extend({ entity: z.literal("well"), input: createWellSchema }),
])
export type SetupEdit = z.infer<typeof setupEdit>
export const setupResult = z.strictObject({
  id: z.uuid(),
  version: z.int32().positive(),
  deleted: z.boolean(),
})
