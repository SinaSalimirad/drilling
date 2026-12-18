import { Elysia } from "elysia"
import { inventoryApi } from "./modules/inventory"
import { projectsApi } from "./modules/projects"
import { wellboreApi } from "./modules/wellbore"
import { localPreflight } from "./shared/local-api"
export const app = new Elysia()
  .get("/health", () => ({ status: "ok" }))
  .use(localPreflight())
  .use(inventoryApi())
  .use(projectsApi())
  .use(wellboreApi())

export type App = typeof app
