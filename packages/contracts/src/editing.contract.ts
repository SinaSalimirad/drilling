import { z } from "zod"

export const editLeaseSchema = z.strictObject({ lock_id: z.uuid() })
export const leaseResponseSchema = editLeaseSchema.extend({ expires_at: z.iso.datetime() })
export const writeGuardSchema = editLeaseSchema.extend({ expected_version: z.int32().positive() })
export type WriteGuard = z.infer<typeof writeGuardSchema>
export const versionInfo = {
  version_id: z.uuid(),
  actor_id: z.uuid(),
  recorded_at: z.iso.datetime(),
  operation: z.enum(["create", "update", "delete", "restore"]),
}
