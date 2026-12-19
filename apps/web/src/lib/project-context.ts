import { createContext, useContext } from "react"
import type { ProjectApi } from "./api"

export const ProjectContext = createContext<{projectId: string; api: ProjectApi} | null>(null)

export function useProject() {
  const project = useContext(ProjectContext)
  if (!project) throw new Error("Select a project first.")
  return project
}
