import type { ProjectApi } from "../../lib/api"
import type { UnitParams } from "@drilling/contracts/units"
import { lazy } from "react"

export const UnitSettings = lazy(() => import("./unit-settings-screen"))
export const settingsKey = ({ scope, owner_id }: UnitParams) => ["unit-settings", scope, owner_id]
export async function fetchSettings(api: ProjectApi, target: UnitParams, signal: AbortSignal) {
  return (await import("./api")).getSettings(api, target, signal)
}
