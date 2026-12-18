import type { WriteGuard } from "@drilling/contracts/inventory"
import type { Transaction } from "@drilling/db"
import { type Editor, type Resource, releaseLock, requireLock } from "@drilling/db/history"
import { ApiError } from "../../errors/api-error"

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
