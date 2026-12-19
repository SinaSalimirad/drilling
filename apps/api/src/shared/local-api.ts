import { errorResponse } from "@drilling/contracts/errors"
import { db } from "@drilling/db"
import { findProject } from "@drilling/db/projects"
import { Elysia } from "elysia"
import { z } from "zod"
import { env } from "../config/env.config"
import { ApiError, failure } from "../errors/api-error"

const scope = z
  .strictObject({
    organization_id: z.uuid(),
    actor_id: z.uuid(),
  })
  .safeParse({
    organization_id: Bun.env.INVENTORY_ORGANIZATION_ID,
    actor_id: Bun.env.INVENTORY_ACTOR_ID,
  })
const sessionId = crypto.randomUUID()
const web = new URL(env.WEB_ORIGIN)
const localWebOrigin =
  env.NODE_ENV === "development" &&
  env.API_HOST === "127.0.0.1" &&
  ["localhost", "127.0.0.1"].includes(web.hostname)
    ? web.origin
    : undefined

// One trusted local operator per API process until authenticated sessions exist.
function localOperator(request: Request) {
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
  return { ...scope.data, session_id: sessionId }
}

export const failures = {
  400: errorResponse,
  403: errorResponse,
  404: errorResponse,
  409: errorResponse,
  415: errorResponse,
  422: errorResponse,
  500: errorResponse,
  503: errorResponse,
}

export function localApi() {
  return new Elysia({ prefix: "/api/v1" })
    .onError(({ error, code, set }) => {
      const requestId = String(set.headers["x-request-id"] ?? crypto.randomUUID())
      if (code === "VALIDATION" && error.type !== "response") {
        const issues = error.all.map((issue) => ({
          path: issue.path.split("/").filter(Boolean),
          message: "Invalid field.",
        }))
        return failure(new ApiError("INVALID_INPUT", issues), requestId)
      }
      if (code === "PARSE") return failure(new ApiError("BAD_REQUEST"), requestId)
      if (code === "NOT_FOUND") return failure(new ApiError("RESOURCE_NOT_FOUND"), requestId)
      return failure(error, requestId)
    })
    .derive(({ request, set }) => {
      set.headers["x-request-id"] = crypto.randomUUID()
      set.headers["cache-control"] = "no-store"
      // Allow the configured local UI to read denied responses as well.
      const origin = request.headers.get("origin")
      if (origin && origin === localWebOrigin) {
        set.headers["access-control-allow-origin"] = origin
        set.headers.vary = "Origin"
      }
      const operator = localOperator(request)
      if (
        request.method !== "GET" &&
        request.method !== "OPTIONS" &&
        request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
          "application/json"
      ) {
        throw new ApiError("UNSUPPORTED_MEDIA_TYPE")
      }
      return { operator }
    })
}

export function localPreflight() {
  return localApi().options("/*", ({ set, status }) => {
    set.headers["access-control-allow-methods"] = "GET, POST, PATCH, DELETE"
    set.headers["access-control-allow-headers"] = "Content-Type, X-Project-Id"
    return status(204)
  })
}

export function localProjectApi() {
  return localApi().derive(async ({ operator, request }) => {
    const projectId = z.uuid().safeParse(request.headers.get("x-project-id"))
    if (!projectId.success) throw new ApiError("INVALID_INPUT")
    const editor = { ...operator, project_id: projectId.data.toLowerCase() }
    if (!(await findProject(db, editor))) throw new ApiError("RESOURCE_NOT_FOUND")
    return { editor, leaseSeconds: 300 }
  })
}
