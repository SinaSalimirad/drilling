import { Elysia } from "elysia"
import { inventoryApi } from "./modules/inventory"
import { projectsApi } from "./modules/projects"
import { localPreflight } from "./shared/local-api"
export const app = new Elysia()
  .get("/health", () => ({ status: "ok" }))
  .use(localPreflight())
  .use(inventoryApi())
  .use(projectsApi())

export type App = typeof app
