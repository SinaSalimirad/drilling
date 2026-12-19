import { lazy } from "react"

export { useWorkspace as useWellbore, type Workspace as WellboreWorkspace } from "./use-workspace"
export const Wellbore = lazy(() => import("./wellbore-screen"))
export { hierarchy } from "./api"
