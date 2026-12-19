import { DEPTH_UNITS } from "@drilling/units"
import { z } from "zod"
import { versionInfo, writeGuardSchema } from "../editing.contract"
import { pageInfo, pageQuery } from "../page.contract"

const name = z
  .string()
  .trim()
  .min(1, "Enter a Rig name.")
  .max(128)
  .refine((value) => !value.includes("\0"))
export const waterDepthSchema = z.strictObject({
  value: z
    .number()
    .min(0)
    .max(99999.99)
    .refine((value) => Number(value.toFixed(2)) === value, "Use at most two decimal places."),
  unit: z.enum(DEPTH_UNITS),
})

const onshore = z.strictObject({
  name,
  type: z.literal("onshore"),
  water_depth: z.null().optional(),
})
const offshore = z.strictObject({
  name,
  type: z.literal("offshore"),
  water_depth: waterDepthSchema,
})
export const createRigSchema = z.discriminatedUnion("type", [onshore, offshore])
export type CreateRigInput = z.infer<typeof createRigSchema>

export const operationalDate = z.iso.date().refine((day) => !day.startsWith("0000-"))
export const assignmentParams = z.strictObject({
  project_id: z.uuid(),
  well_id: z.uuid().toLowerCase(),
})
export const assignmentQuery = pageQuery.extend({ operational_date: operationalDate.optional() })
const reference = z.strictObject({ id: z.uuid().toLowerCase(), version: z.int32().positive() })
export const migrationSchema = writeGuardSchema.extend({
  expected_assignment: reference.nullable(),
  destination: z.discriminatedUnion("kind", [
    reference.extend({ kind: z.literal("existing") }),
    z.strictObject({ kind: z.literal("new"), rig: createRigSchema }),
  ]),
  effective_from: operationalDate,
  remarks: z
    .string()
    .trim()
    .refine((value) => !value.includes("\0"))
    .optional(),
})
export type Migration = z.infer<typeof migrationSchema>
const rigSchema = z.discriminatedUnion("type", [
  onshore.extend({
    ...reference.shape,
    water_depth: z.null(),
    water_depth_ft: z.null(),
  }),
  offshore.extend({
    ...reference.shape,
    water_depth_ft: z.number().nonnegative(),
  }),
])
export const rigPage = z.strictObject({ ...pageInfo, data: z.array(rigSchema) })
export const assignmentSchema = reference.extend({
  well_id: z.uuid(),
  rig: rigSchema,
  effective_from: operationalDate,
  effective_to: operationalDate.nullable(),
  remarks: z.string().nullable(),
})
export type Assignment = z.infer<typeof assignmentSchema>
export const assignmentPage = z.strictObject({
  ...pageInfo,
  operational_date: operationalDate.nullable(),
  applicable: assignmentSchema.nullable(),
  latest: assignmentSchema.nullable(),
  data: z.array(
    assignmentSchema.extend({
      versions: z.array(z.strictObject({ ...versionInfo, snapshot: assignmentSchema })),
    }),
  ),
})
