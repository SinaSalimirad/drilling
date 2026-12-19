import type { Project, Well } from "@drilling/contracts/projects"
import type { Assignment } from "@drilling/contracts/rigs"
import type { Wellbore } from "@drilling/contracts/wellbore"
import { useInfiniteQuery, useQueries } from "@tanstack/react-query"
import {
  Boxes,
  Drill,
  Folder,
  FolderOpen,
  Gauge,
  GitBranch,
  Layers,
  type LucideIcon,
  Package,
  Ruler,
  TowerControl,
} from "lucide-react"
import { projectApi } from "../../lib/api"
import { listWells as operationalWells } from "../../lib/project-wells"
import { hierarchy } from "../wellbore"
import { assignments, listProjects, listRigs, listWells, projectError } from "./api"

export type Destination = "Product" | "Unit Settings" | "Mud Pumps" | "Inventory" | "Geometry"
export type Node = {
  key: string
  label: string
  icon: LucideIcon
  project: Project
  well?: Well
  rig?: Assignment["rig"]
  assignment?: Assignment | null
  bore?: Wellbore
  destination?: Destination
  children?: Node[]
  notice?: Notice
}
type Notice = { text: string; retry?: () => void }
function notice(
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => void } | undefined,
): Notice | undefined {
  if (!query || query.isPending) return { text: "Loading…" }
  if (query.isError) return { text: projectError(query.error), retry: query.refetch }
}
async function projectWells(id: string, signal: AbortSignal) {
  const first = await listWells(id, 1, signal)
  const rows = [...first.data]
  for (let page = 2; page <= first.total_pages; page++)
    rows.push(...(await listWells(id, page, signal)).data)
  return rows
}
export function operationalPage(projectId:string, page: number) {
  return {
    queryKey: ["inventory-wells", projectId, page],
    queryFn: ({ signal }: { signal: AbortSignal }) => operationalWells(projectApi(projectId), page, signal),
    retry: false,
    staleTime: 30000,
  }
}

function boreNodes(project: Project, well: Well, rows: Wellbore[]) {
  const byParent = new Map<string | null, Node[]>()
  for (const bore of rows) {
    const siblings = byParent.get(bore.parent_wellbore_id) ?? []
    siblings.push({
      key: `bore:${bore.id}`,
      label: bore.name,
      icon: bore.parent_wellbore_id ? GitBranch : Layers,
      project,
      well,
      bore,
      destination: "Geometry",
    })
    byParent.set(bore.parent_wellbore_id, siblings)
  }
  for (const siblings of byParent.values())
    for (const item of siblings) {
      if (item.bore) item.children = byParent.get(item.bore.id)
    }
  return byParent.get(null) ?? []
}

export function useExplorerData(open: Set<string>, day: string) {
  const projects = useInfiniteQuery({
    queryKey: ["projects", "explorer"],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => listProjects(pageParam, signal),
    getNextPageParam: (last) => (last.page < last.total_pages ? last.page + 1 : undefined),
    retry: false,
    staleTime: 30000,
  })
  const rows = projects.data?.pages.flatMap((page) => page.data) ?? []
  const wells = useQueries({
    queries: rows.map((p) => ({
      queryKey: ["project-wells", p.id, "explorer"],
      enabled: open.has(`wells:${p.id}`),
      queryFn: ({ signal }) => projectWells(p.id, signal),
      retry: false,
      staleTime: 30000,
    })),
  })
  const registers = useQueries({
    queries: rows.map((p) => ({
      queryKey: ["project-rigs", p.id],
      enabled: open.has(`rigs:${p.id}`),
      queryFn: ({ signal }) => listRigs(p.id, signal),
      retry: false,
      staleTime: 30000,
    })),
  })
  const loaded = wells.flatMap((q) => q.data ?? [])
  const links = useQueries({
    queries: loaded.map((well) => ({
      queryKey: ["rig-assignments", well.project_id, well.id, 1, day],
      enabled: open.has(well.id),
      queryFn: ({ signal }) => assignments(well, 1, day, signal),
      retry: false,
      staleTime: 30000,
    })),
  })
  const trees = useQueries({
    queries: loaded.map((well) => ({
      queryKey: ["wellbores", well.id],
      enabled: open.has(`bores:${well.id}`),
      queryFn: ({ signal }) => hierarchy(projectApi(well.project_id), well.id, signal),
      retry: false,
      staleTime: 30000,
    })),
  })
  const index = new Map(loaded.map((w, i) => [w.id, i]))
  function wellNode(project: Project, well: Well): Node {
    const i = index.get(well.id)
    const link = i === undefined ? undefined : links[i]
    const tree = i === undefined ? undefined : trees[i]
    const assignment = link?.isSuccess ? link.data.applicable : undefined
    const children: Node[] = [
      {
        key: `assignment:${well.id}`,
        icon: Drill,
        project,
        well,
        assignment,
        rig: assignment?.rig,
        label:
          assignment === undefined
            ? "Rig"
            : assignment
              ? `Rig · ${assignment.rig.name} · ${assignment.rig.id.slice(0, 8)}`
              : "Rig · Unassigned",
        notice: notice(link),
      },
    ]
      children.push(
        {
          key: `bores:${well.id}`,
          label: "Wellbores",
          icon: Layers,
          project,
          well,
          children: boreNodes(project, well, tree?.data ?? []),
          notice: notice(tree),
        },
        {
          key: `pumps:${well.id}`,
          label: "Mud Pumps",
          icon: Gauge,
          project,
          well,
          destination: "Mud Pumps",
        },
        {
          key: `inventory:${well.id}`,
          label: "Inventory",
          icon: Boxes,
          project,
          well,
          destination: "Inventory",
        },
      )
    return { key: well.id, label: well.name, icon: TowerControl, project, well, children }
  }
  const roots = rows.map((project, i): Node => {
    const children: Node[] = [
      {
        key: `wells:${project.id}`,
        label: "Wells",
        icon: Folder,
        project,
        notice: notice(wells[i]),
        children: (wells[i].data ?? []).map((well) => wellNode(project, well)),
      },
      {
        key: `rigs:${project.id}`,
        label: "Rigs",
        icon: Folder,
        project,
        notice: notice(registers[i]),
        children: (registers[i].data ?? []).map((rig) => ({
          key: `rig:${rig.id}`,
          label: `${rig.name} · ${rig.id.slice(0, 8)}`,
          icon: Drill,
          project,
          rig,
        })),
      },
    ]
      children.push(
        {
          key: `products:${project.id}`,
          label: "Products",
          icon: Package,
          project,
          destination: "Product",
        },
        {
          key: `units:${project.id}`,
          label: "Unit Settings",
          icon: Ruler,
          project,
          destination: "Unit Settings",
        },
      )
    return {
      key: project.id,
      label: project.name,
      icon: FolderOpen,
      project,
      children,
    }
  })
  return { projects, roots }
}
