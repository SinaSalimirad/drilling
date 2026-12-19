import { z } from "zod"

export const errorCode = z.enum([
  "INVALID_INPUT",
  "BAD_REQUEST",
  "ACCESS_DENIED",
  "RESOURCE_NOT_FOUND",
  "DUPLICATE_RECORD",
  "VERSION_CONFLICT",
  "CASCADE_PREVIEW_STALE",
  "SETUP_IN_USE",
  "RIG_UNAVAILABLE",
  "ASSIGNMENT_DATE",
  "PUMP_IN_USE",
  "PRODUCT_IN_USE",
  "PRODUCT_DETAILS_LOCKED",
  "RESOURCE_LOCKED",
  "LOCK_EXPIRED",
  "INITIAL_NOT_FIRST",
  "NEGATIVE_STOCK",
  "SECTION_CONFLICT",
  "INTERNAL_ERROR",
  "UNSUPPORTED_MEDIA_TYPE",
  "SERVICE_UNAVAILABLE",
])

export const errorResponse = z.strictObject({
  code: errorCode,
  message: z.string(),
  request_id: z.uuid(),
  issues: z
    .array(
      z.strictObject({ path: z.array(z.union([z.string(), z.number()])), message: z.string() }),
    )
    .optional(),
})
export type ErrorCode = z.infer<typeof errorCode>
export type ErrorResponse = z.infer<typeof errorResponse>
