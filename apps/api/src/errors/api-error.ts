import { type ErrorCode, type ErrorResponse, errorResponse } from "@drilling/contracts/errors"

const errors = {
  BAD_REQUEST: [400, "Malformed request."],
  INVALID_INPUT: [422, "Check the submitted fields."],
  ACCESS_DENIED: [403, "Access is not available."],
  RESOURCE_NOT_FOUND: [404, "Resource not found."],
  DUPLICATE_RECORD: [409, "A record with this identity already exists."],
  PRODUCT_DETAILS_LOCKED: [409, "Only origin can change for a product with inventory history."],
  PRODUCT_IN_USE: [409, "A selected product has inventory history. No products were deleted."],
  VERSION_CONFLICT: [409, "The record changed. Refresh before editing."],
  CASCADE_PREVIEW_STALE: [409, "The impact changed. Review the refreshed preview."],
  SETUP_IN_USE: [409, "This record has dependencies and cannot be removed."],
  RIG_UNAVAILABLE: [
    409,
    "This Rig is already assigned during the requested period. Choose another Rig or date.",
  ],
  ASSIGNMENT_DATE: [422, "Choose a date after the latest scheduled assignment start."],
  PUMP_IN_USE: [
    409,
    "Remove current configurations and daily operations before deleting the pump.",
  ],
  RESOURCE_LOCKED: [409, "Another editor holds this record."],
  LOCK_EXPIRED: [409, "The edit lock is missing, expired or no longer yours."],
  INITIAL_NOT_FIRST: [
    422,
    "Initial stock is only allowed on the product’s first day at this well.",
  ],
  NEGATIVE_STOCK: [422, "The change would cause negative stock on this or a later day."],
  SECTION_CONFLICT: [409, "Another section is already assigned to this well and date."],
  UNSUPPORTED_MEDIA_TYPE: [415, "Expected a JSON request."],
  SERVICE_UNAVAILABLE: [503, "Service temporarily unavailable."],
  INTERNAL_ERROR: [500, "Unable to complete the request."],
} as const satisfies Record<ErrorCode, readonly [number, string]>

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly issues?: ErrorResponse["issues"],
  ) {
    super(errors[code][1])
  }
}

function databaseError(error: unknown): ErrorCode {
  const cause = error instanceof Error && error.cause ? error.cause : error
  if (typeof cause === "object" && cause && "code" in cause) {
    switch (cause.code) {
      case "23P01":
        return "constraint" in cause && cause.constraint === "rig_assignments_rig_overlap"
          ? "RIG_UNAVAILABLE"
          : "VERSION_CONFLICT"
      case "23505":
        return "DUPLICATE_RECORD"
      case "23503":
        return "RESOURCE_NOT_FOUND"
      case "23514":
      case "22003":
        return "INVALID_INPUT"
      case "40001":
      case "40P01":
        return "VERSION_CONFLICT"
      case "ECONNREFUSED":
      case "ETIMEDOUT":
        return "SERVICE_UNAVAILABLE"
    }
  }
  return "INTERNAL_ERROR"
}

export function failure(error: unknown, requestId: string) {
  const code = error instanceof ApiError ? error.code : databaseError(error)
  const [status, message] = errors[code]
  if (status >= 500) console.error("API failure", { code, request_id: requestId })
  if (code === "ACCESS_DENIED" || code === "LOCK_EXPIRED")
    console.warn("API access rejected", { code, request_id: requestId })
  const body = errorResponse.parse({
    code,
    message,
    request_id: requestId,
    issues: error instanceof ApiError ? error.issues : undefined,
  })
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
  })
}
