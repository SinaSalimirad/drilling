import { lazy } from "react"

export { type PumpWorkspace, usePumps } from "./use-pumps"
export const Pumps = lazy(() => import("./pumps-screen"))
