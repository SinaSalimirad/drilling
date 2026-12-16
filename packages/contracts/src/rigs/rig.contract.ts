import { RIG_TYPES } from "@drilling/constants/rig"
import { z } from "zod"

export const createRigSchema = z
  .strictObject({
    project_id: z.uuid(),
    name: z.string().trim().min(1).max(128),
    type: z.enum(RIG_TYPES),
    water_depth: z.number().min(-99999.99).max(99999.99).multipleOf(0.01).nullish(),
  })
  .refine((rig) => rig.type === "offshore" || rig.water_depth == null, {
    path: ["water_depth"],
    message: "Only offshore rigs can have a water depth.",
  })

export type CreateRigInput = z.infer<typeof createRigSchema>
