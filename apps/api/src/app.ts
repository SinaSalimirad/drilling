import { Elysia } from "elysia"
import { inventoryApi } from "./features/inventory"
import { localInventoryAccess } from "./features/inventory/local"

export const app = new Elysia()
  .get("/health", () => ({ status: "ok" }))
  .use(inventoryApi(localInventoryAccess))

export type App = typeof app
