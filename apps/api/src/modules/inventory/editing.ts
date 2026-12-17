import type { pageQuery, WriteGuard } from "@drilling/contracts/inventory"
import type { Transaction } from "@drilling/db"
import { type Editor, type Resource, releaseLock, requireLock } from "@drilling/db/history"
import type { z } from "zod"
import { ApiError } from "../../errors/api-error"

export function pagination(query: z.infer<typeof pageQuery>) {
  const page = Number(query.page ?? 1)
  const limit = Number(query.page_size ?? 25)
  return {
    limit,
    offset: (page - 1) * limit,
    info: (total: number) => ({
      page,
      page_size: limit,
      total_items: total,
      total_pages: Math.ceil(total / limit),
    }),
  }
}

export async function verifyEdit(
  tx: Transaction,
  editor: Editor,
  resource: Resource,
  guard: WriteGuard,
  version: number,
) {
  if (version !== guard.expected_version) throw new ApiError("VERSION_CONFLICT")
  if (!(await requireLock(tx, editor, resource, guard.lock_id))) throw new ApiError("LOCK_EXPIRED")
}

export async function finishEdit(
  tx: Transaction,
  editor: Editor,
  resource: Resource,
  guard: WriteGuard,
) {
  if (!(await releaseLock(tx, editor, resource, guard.lock_id))) throw new ApiError("LOCK_EXPIRED")
}
