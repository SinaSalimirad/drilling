import { pageInfo, pageQuery } from "../page.contract"

export { pageQuery }

import { WELL_DESIGNATIONS, WELL_TYPES } from "@drilling/constants/well"
import { z } from "zod"

const name = z.string().trim().min(1).max(128)
export const createProjectSchema = z.strictObject({ name })
export const createWellSchema = z.strictObject({
  name,
  type: z.enum(WELL_TYPES),
  designation: z.enum(WELL_DESIGNATIONS).nullable(),
})
export const projectParams = z.strictObject({ project_id: z.uuid() })
export const projectSchema = z.strictObject({ id: z.uuid(), name: z.string() })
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
