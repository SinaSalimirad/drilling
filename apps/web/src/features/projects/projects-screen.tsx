import type { Project, Well } from "@drilling/contracts/projects"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useBlocker } from "@tanstack/react-router"
import { ChevronRight, FolderOpen, PanelLeftOpen, Plus } from "lucide-react"
import { type ReactNode, useEffect, useRef, useState } from "react"
import type { View } from "../../app/commands"
import type { Selection } from "../../app/context"
import { projectError, setupDepth } from "./api"
import { SetupForm } from "./create-form"
import { type Destination, type Node, operationalPage, useExplorerData } from "./explorer-data"
import { type Action, Actions, BranchStatus, ProjectExplorer } from "./project-explorer"
import { RigHistory } from "./rig-dialogs"
import { EditSetup } from "./setup-actions"

type Request =
  | { kind: "create"; project?: Project }
  | { kind: "history"; well: Well }
  | { kind: "edit" | "remove" | "migration"; row: Project | Well; project?: Project }

function Creation({
  project,
  close,
  created,
}: {
  project?: Project
  close: () => void
  created: (id: string) => void
}) {
  const [pending, setPending] = useState(false)
  useBlocker({ shouldBlockFn: () => pending, enableBeforeUnload: pending })
  const depth = useQuery({
    queryKey: ["setup-depth", project?.id],
    queryFn: ({ signal }) => setupDepth(project?.id ?? "", undefined, signal),
    enabled: !!project,
    staleTime: Infinity,
    retry: false,
    gcTime: 0,
  })
  return (
    <Dialog
      title={project ? "New well" : "New project"}
      onClose={() => {
        if (!pending) close()
      }}
    >
      {project && (
        <p className="mb-4 text-muted-foreground">
          Add a well to start tracking its drilling operations and daily reports.
        </p>
      )}
      {project && depth.isPending ? (
        <p role="status">Loading project units…</p>
      ) : project && depth.isError ? (
        <p role="alert">
          {projectError(depth.error)} <Button onClick={() => depth.refetch()}>Retry</Button>
        </p>
      ) : (
        <SetupForm
          project={project}
          creation={{ unit: depth.data?.unit ?? "", pending: setPending, cancel: close }}
          onCreated={created}
        />
      )}
    </Dialog>
  )
}

function findNode(nodes: Node[], key: string): Node | undefined {
  for (const node of nodes) {
    if (node.key === key) return node
    if (node.children) {
      const child = findNode(node.children, key)
      if (child) return child
    }
  }
}

export function ProjectsScreen({
  view,
  show,
  selection,
  openGeometry,
  dateControls,
}: {
  view: "Project" | "Well"
  show: (next: View, wellId?: string) => void
  selection: Selection
  openGeometry: (wellId: string, boreId?: string) => void
  dateControls: ReactNode
}) {
  const client = useQueryClient()
  const { day, target, setTarget } = selection
  const [open, setOpen] = useState(
    () =>
      new Set(
        target
          ? [
              target.projectId,
              `wells:${target.projectId}`,
              ...(target.wellId ? [target.wellId] : []),
            ]
          : [],
      ),
  )
  const { roots, projects } = useExplorerData(open, day)
  const [key, setKey] = useState(target?.wellId ?? target?.projectId ?? "")
  const [collapsed, setCollapsed] = useState(() => window.matchMedia("(max-width: 1023px)").matches)
  const [request, setRequest] = useState<Request>()
  const [reset, setReset] = useState(0)
  const [error, setError] = useState("")
  const navigation = useRef(0)
  useEffect(
    () => () => {
      navigation.current++
    },
    [],
  )
  const previous = useRef(view)
  useEffect(() => {
    if (previous.current === view) return
    previous.current = view
    if (!target) return
    const id = target.projectId
    setKey(view === "Project" ? id : (target.wellId ?? `wells:${id}`))
    if (view === "Well") setOpen((prev) => new Set(prev).add(id).add(`wells:${id}`))
  }, [view, target])

  const selected = findNode(roots, key)
  function toggle(id: string) {
    setOpen((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }
  function reveal(id: string, project?: Project) {
    setOpen((prev) => {
      const next = new Set(prev).add(id)
      if (project) next.add(project.id).add(`wells:${project.id}`)
      return next
    })
    setReset((value) => value + 1)
    setKey(id)
    setTarget(project ? { projectId: project.id, wellId: id } : { projectId: id })
    setRequest(undefined)
  }
  async function navigate(node: Node, destination: Destination) {
    const token = ++navigation.current
    const projectId = node.project.id
    const wellId = node.well?.id
    setError("")
    try {
      let inventoryPage: number | undefined
      if (destination === "Inventory" && wellId) {
        for (let page = 1; ; page++) {
          const result = await client.fetchQuery(operationalPage(projectId,page))
          if (token !== navigation.current) return
          if (result.project.id !== projectId) throw new Error()
          if (result.data.some((row) => row.id === wellId)) {
            inventoryPage = page
            break
          }
          if (page >= result.total_pages) throw new Error()
        }
      }
      setTarget({ projectId, wellId, inventoryPage })
      setKey(wellId ?? projectId)
      if (destination === "Geometry") {
        if (wellId) openGeometry(wellId, node.bore?.id)
      } else show(destination, wellId)
    } catch (cause) {
      if (navigation.current === token) setError(projectError(cause))
    }
  }
  function choose(node: Node) {
    if (node.destination) {
      void navigate(node, node.destination)
      return
    }
    navigation.current++
    setError("")
    setKey(node.key)
    setTarget({ projectId: node.project.id, wellId: node.well?.id })
    setOpen((prev) => {
      const next = new Set(prev).add(node.project.id)
      if (node.well) next.add(`wells:${node.project.id}`).add(node.well.id)
      if (node.rig && !node.well) next.add(`rigs:${node.project.id}`)
      if (node.children) next.add(node.key)
      return next
    })
    if (window.matchMedia("(max-width: 1023px)").matches) setCollapsed(true)
  }
  function actions(node: Node): Action[] {
    const { well, project } = node
    const launch = (label: string, destination: Destination) => ({
      label,
      run: () => void navigate(node, destination),
    })
    const create = { label: "New well", run: () => setRequest({ kind: "create", project }) }
    if (node.key === `wells:${project.id}`) return [create]
    if (node.key === project.id)
      return [
        create,
        { label: "Edit project", run: () => setRequest({ kind: "edit", row: project }) },
        launch("Open Products", "Product"), launch("Open Unit Settings", "Unit Settings"),
        { label: "Remove project", run: () => setRequest({ kind: "remove", row: project }) },
      ]
    if (!well) return []
    if (node.key === `bores:${well.id}`) return [launch("Open Wellbores", "Geometry")]
    const rigActions: Action[] = [
      { label: "Migration", run: () => setRequest({ kind: "migration", project, row: well }) },
      { label: "Rig history", run: () => setRequest({ kind: "history", well }) },
    ]
    if (node.key === `assignment:${well.id}`) return rigActions
    if (node.key !== well.id) return []
    return [
      { label: "Edit well", run: () => setRequest({ kind: "edit", project, row: well }) },
      ...rigActions,
                  launch("Open Wellbores", "Geometry"),
            launch("Open Mud Pumps", "Mud Pumps"),
            launch("Open Inventory", "Inventory"),

      { label: "Remove well", run: () => setRequest({ kind: "remove", project, row: well }) },
    ]
  }
  function close() {
    setRequest(undefined)
  }
  function newProject() {
    setRequest({ kind: "create" })
  }
  const footer = (
    <div className="p-2 text-muted-foreground">
      {projects.isPending ? (
        <p role="status">Loading projects…</p>
      ) : projects.isError ? (
        <p role="alert">
          {projectError(projects.error)} <Button onClick={() => projects.refetch()}>Retry</Button>
        </p>
      ) : !roots.length ? (
        <p>No projects yet.</p>
      ) : (
        projects.hasNextPage && (
          <Button disabled={projects.isFetchingNextPage} onClick={() => projects.fetchNextPage()}>
            {projects.isFetchingNextPage ? "Loading…" : "Load more projects"}
          </Button>
        )
      )}
    </div>
  )
  const Icon = selected?.icon ?? FolderOpen
  const items = selected ? actions(selected) : []
  const primary = items.find(
    (item) =>
      item.label === "New well" || item.label === "Migration" || item.label === "Open Wellbores",
  )
  return (
    <>
      <div className={collapsed ? "hidden" : "flex min-h-0 shrink-0"}>
        <ProjectExplorer
          roots={roots}
          open={open}
          selected={key}
          toggle={toggle}
          choose={choose}
          actions={actions}
          create={newProject}
          collapse={() => setCollapsed(true)}
          footer={footer}
          reset={reset}
        />
      </div>
      <section className="min-w-0 flex-1 overflow-auto p-4 lg:p-6">
        <header className="mb-4 flex flex-wrap items-center gap-2">
          {collapsed && (
            <Button
              className="control"
              title="Show Project Explorer"
              aria-label="Show Project Explorer"
              onClick={() => setCollapsed(false)}
            >
              <PanelLeftOpen size={16} />
            </Button>
          )}
          <Icon size={20} className="shrink-0 text-primary" />
          <h1 className="min-w-0 break-words text-xl font-semibold">
            {selected?.label ?? (view === "Well" ? "Wells" : "Projects")}
          </h1>
          {dateControls}
        </header>
        {error && (
          <p role="alert" className="mb-3 text-destructive">
            {error}
          </p>
        )}
        <div className="panel">
          <div className="panel-heading">
            <span className="mr-auto truncate">
              {selected
                ? selected.well
                  ? `${selected.project.name} / ${selected.well.name}`
                  : selected.project.name
                : "Projects"}
            </span>
            {!selected ? (
              <Button className="control" onClick={newProject}>
                <Plus size={14} />
                New project
              </Button>
            ) : (
              <>
                {primary && (
                  <Button className="control" onClick={primary.run}>
                    {primary.label}
                  </Button>
                )}
                <Actions node={selected} items={items} />
              </>
            )}
          </div>
          {selected && <Details node={selected} />}
          {(selected ? (selected.children ?? []) : roots).map((node) => (
            <div
              key={node.key}
              className="flex items-center gap-2 border-b px-3 last:border-0 hover:bg-muted"
            >
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left"
                onClick={() => choose(node)}
              >
                <node.icon size={16} className="shrink-0 text-primary" />
                <span className="truncate font-medium">{node.label}</span>
                <span className="ml-auto truncate text-xs text-muted-foreground">
                  {node.key === node.well?.id ? node.well?.type : node.rig?.type}
                </span>
                <ChevronRight size={14} />
              </button>
              <Actions node={node} items={actions(node)} />
            </div>
          ))}
          {!selected && footer}
        </div>
      </section>
      {request?.kind === "create" ? (
        <Creation
          project={request.project}
          close={close}
          created={(id) => reveal(id, request.project)}
        />
      ) : request?.kind === "history" ? (
        <RigHistory well={request.well} close={close} />
      ) : (
        request && (
          <EditSetup
            row={request.row}
            project={request.project}
            remove={request.kind === "remove"}
            migration={request.kind === "migration"}
            close={close}
          />
        )
      )}
    </>
  )
}

function Details({ node }: { node: Node }) {
  const { project, well, assignment, rig } = node
  return (
    <div className="grid gap-1 border-b bg-muted/40 px-4 py-3 text-muted-foreground">
      {node.key === project.id && (
        <span className="select-all break-all font-mono text-xs">{project.id}</span>
      )}
      {node.key === well?.id && (
        <p>
          {well.type} · {well.designation?.replaceAll("_", " ") ?? "No designation"}
        </p>
      )}
      {assignment === null && <p>Unassigned on the selected date.</p>}
      {assignment && (
        <p>
          From {assignment.effective_from} ·{" "}
          {assignment.effective_to ? `Until ${assignment.effective_to} (exclusive)` : "Open-ended"}
        </p>
      )}
      {rig && (
        <>
          <p>
            {rig.type}
            {rig.water_depth && ` · Entered depth ${rig.water_depth.value} ${rig.water_depth.unit}`}
          </p>
          <span className="select-all break-all font-mono text-xs">{rig.id}</span>
        </>
      )}
      {node.notice || node.children?.length === 0 ? (
        <BranchStatus node={node} />
      ) : (
        node.children && <p>{node.children.length} items</p>
      )}
    </div>
  )
}
