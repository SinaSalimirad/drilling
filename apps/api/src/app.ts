import { Elysia } from "elysia"
import { inventoryApi, localInventoryAccess } from "./modules/inventory"

export const app = new Elysia()
  .get("/health", () => ({ status: "ok" }))
  .use(inventoryApi(localInventoryAccess))

export type App = typeof app
