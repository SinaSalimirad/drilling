import { Elysia } from "elysia"
import { inventoryApi } from "./modules/inventory"
import { projectsApi } from "./modules/projects"
import { pumpsApi } from "./modules/pumps"
import { unitsApi } from "./modules/units"
import { geometryApi, wellboreApi } from "./modules/wellbore"
import { localPreflight } from "./shared/local-api"
export const app = new Elysia()
  .get("/health", () => ({ status: "ok" }))
  .use(localPreflight())
  .use(inventoryApi())
  .use(projectsApi())
  .use(pumpsApi())
  .use(wellboreApi())
  .use(geometryApi())
  .use(unitsApi())

export type App = typeof app
