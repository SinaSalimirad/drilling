import { leaseParams, leaseResponseSchema } from "@drilling/contracts/inventory"
import { db } from "@drilling/db"
import {
  acquireLock,
  type Editor,
  type Resource,
  releaseLock,
  renewLock,
} from "@drilling/db/history"
import { findMovement, projectProduct } from "@drilling/db/inventory"
import type { z } from "zod"
import { ApiError } from "../../errors/api-error"

type LeaseOperation = { action: "acquire" } | { action: "renew"; lock_id: string }

export function editLease(
  editor: Editor,
  params: z.infer<typeof leaseParams>,
  operation: LeaseOperation,
  seconds: number,
) {
  const { entity, id } = leaseParams.parse(params)
  const target: Resource = {
    entity: entity === "inventory" ? "inventory" : "project_product",
    entity_id: id,
  }
  return db.transaction(async (tx) => {
    const record =
      entity === "inventory"
        ? await findMovement(tx, editor, id)
        : await projectProduct(tx, editor, id)
    if (!record) throw new ApiError("RESOURCE_NOT_FOUND")
    const lock =
      operation.action === "acquire"
        ? await acquireLock(tx, editor, target, seconds)
        : await renewLock(tx, editor, target, operation.lock_id, seconds)
    if (!lock)
      throw new ApiError(operation.action === "acquire" ? "RESOURCE_LOCKED" : "LOCK_EXPIRED")
    return leaseResponseSchema.parse({
      lock_id: lock.lock_id,
      expires_at: lock.expires_at.toISOString(),
    })
  })
}

export function cancelLease(editor: Editor, params: z.infer<typeof leaseParams>, lockId: string) {
  const target: Resource = {
    entity: params.entity === "inventory" ? "inventory" : "project_product",
    entity_id: params.id,
  }
  return db.transaction(async (tx) => {
    if (!(await releaseLock(tx, editor, target, lockId))) throw new ApiError("LOCK_EXPIRED")
    return { released: true }
  })
}
