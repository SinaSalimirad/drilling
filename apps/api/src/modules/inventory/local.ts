import { z } from "zod"
import { env } from "../../config/env.config"
import { ApiError } from "../../errors/api-error"
import type { ResolveAccess } from "./inventory.routes"

const scope = z
  .strictObject({
    organization_id: z.uuid(),
    project_id: z.uuid(),
    actor_id: z.uuid(),
  })
  .safeParse({
    organization_id: Bun.env.INVENTORY_ORGANIZATION_ID,
    project_id: Bun.env.INVENTORY_PROJECT_ID,
    actor_id: Bun.env.INVENTORY_ACTOR_ID,
  })
const sessionId = crypto.randomUUID()
const web = new URL(env.WEB_ORIGIN)
export const localWebOrigin =
  env.NODE_ENV === "development" &&
  env.API_HOST === "127.0.0.1" &&
  ["localhost", "127.0.0.1"].includes(web.hostname)
    ? web.origin
    : undefined

// One trusted local operator per API process until authenticated sessions exist.
export const localInventoryAccess: ResolveAccess = (request) => {
  const origin = request.headers.get("origin")
  const host = request.headers.get("host")
  if (
    env.NODE_ENV !== "development" ||
    Bun.env.INVENTORY_LOCAL !== "true" ||
    env.API_HOST !== "127.0.0.1" ||
    host !== new URL(`http://127.0.0.1:${env.PORT}`).host ||
    (origin !== null && origin !== `http://${host}` && origin !== localWebOrigin) ||
    !scope.success
  ) {
    throw new ApiError("ACCESS_DENIED")
  }
  return { editor: { ...scope.data, session_id: sessionId }, leaseSeconds: 300 }
}
