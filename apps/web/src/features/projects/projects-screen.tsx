import type { Project } from "@drilling/contracts/projects"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@drilling/ui/components/table"
import { useQuery } from "@tanstack/react-query"
import { ChevronLeft, ChevronRight, Folder, Plus, RefreshCw, TowerControl } from "lucide-react"
import { useState } from "react"
import { listProjects, listWells, projectError, setupDepth } from "./api"
import { SetupForm } from "./create-form"
import { SetupActions } from "./setup-actions"

type View = "Project" | "Well"

function Pages({
  page,
  total,
  change,
}: {
  page: number
  total: number
  change: (page: number) => void
}) {
  if (total <= 1 && page === 1) return null
  return (
    <div className="flex items-center gap-2 text-xs">
      <Button
        className="control"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => change(page - 1)}
      >
        <ChevronLeft size={14} />
      </Button>
      {page} / {total}
      <Button
        className="control"
        aria-label="Next page"
        disabled={page >= total}
        onClick={() => change(page + 1)}
      >
        <ChevronRight size={14} />
      </Button>
    </div>
  )
}

function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-3 p-4">
      {projectError(error)}
      <Button className="control" onClick={retry}>
        <RefreshCw size={14} />
        Retry
      </Button>
    </div>
  )
}

export function ProjectsScreen({ view, show }: { view: View; show: (view: View) => void }) {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState("")
  const projects = useQuery({
    queryKey: ["projects", page],
    queryFn: ({ signal }) => listProjects(page, signal),
    retry: false,
  })
  const rows = projects.data?.data ?? []
  const project = rows.find((item) => item.id === selected)
  const choosing = view === "Well"
  const Icon = choosing ? TowerControl : Folder
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <Icon size={20} className="text-primary" />
        <h1 className="text-xl font-semibold">{choosing ? "Wells" : "Projects"}</h1>
        {choosing && (
          <select
            aria-label="Project"
            className="control max-w-full"
            value={project?.id ?? ""}
            onChange={(event) => setSelected(event.target.value)}
            disabled={!rows.length}
          >
            <option value="">Select project</option>
            {rows.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.id.slice(0, 8)}
              </option>
            ))}
          </select>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Pages
            page={page}
            total={projects.data?.total_pages ?? 0}
            change={(next) => {
              setSelected("")
              setPage(next)
            }}
          />
          <Button className="control" onClick={() => show(choosing ? "Project" : "Well")}>
            {choosing ? "Projects" : "Wells"}
            <ChevronRight size={14} />
          </Button>
        </div>
      </header>
      {projects.isPending ? (
        <p role="status">Loading projects…</p>
      ) : projects.isError ? (
        <LoadError error={projects.error} retry={() => projects.refetch()} />
      ) : choosing ? (
        project ? (
          <Wells key={project.id} project={project} />
        ) : (
          <div className="panel p-5 text-muted-foreground">
            {rows.length
              ? "Select a project to view and add wells."
              : "Create a project before adding a well."}
          </div>
        )
      ) : (
        <div className="grid items-start gap-4 @3xl:grid-cols-[18rem_minmax(0,1fr)]">
          <SetupForm
            onCreated={(id) => {
              setPage(1)
              setSelected(id)
            }}
          />
          <div className="panel">
            <h2 className="panel-heading border-b">Projects ({projects.data.total_items})</h2>
            {rows.length === 0 ? (
              <p className="p-4 text-muted-foreground">No projects yet.</p>
            ) : (
              rows.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 border-b px-4 py-2 last:border-0 aria-current:bg-accent"
                  aria-current={selected === item.id}
                >
                  <Folder className="shrink-0 text-primary" size={16} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium">{item.name}</p>
                    <p className="select-all break-all font-mono text-xs text-muted-foreground">
                      {item.id}
                    </p>
                  </div>
                  <SetupActions row={item} />
                  <Button
                    className="control"
                    onClick={() => {
                      setSelected(item.id)
                      show("Well")
                    }}
                  >
                    <TowerControl size={14} />
                    Wells
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function Wells({ project }: { project: Project }) {
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const [pending, setPending] = useState(false)
  const depth = useQuery({
    staleTime: Infinity,
    queryKey: ["setup-depth", project.id, creating],
    queryFn: ({ signal }) => setupDepth(project.id, undefined, signal),
    enabled: creating,
    retry: false,
    gcTime: 0,
  })
  const wells = useQuery({
    queryKey: ["project-wells", project.id, page],
    queryFn: ({ signal }) => listWells(project.id, page, signal),
    retry: false,
  })
  return (
    <>
      {creating && (
        <Dialog
          title="New well"
          onClose={() => {
            if (!pending) setCreating(false)
          }}
        >
          <p className="mb-4 text-muted-foreground">
            Add a well to start tracking its drilling operations and daily reports.
          </p>
          {depth.isPending ? (
            <p role="status">Loading project units…</p>
          ) : depth.isError ? (
            <LoadError error={depth.error} retry={() => depth.refetch()} />
          ) : (
            <SetupForm
              project={project}
              creation={{
                unit: depth.data.unit,
                pending: setPending,
                cancel: () => setCreating(false),
              }}
              onCreated={() => {
                setPage(1)
                setCreating(false)
              }}
            />
          )}
        </Dialog>
      )}
      <div className="panel">
        <div className="panel-heading justify-between border-b">
          <h2>Wells {wells.data && `(${wells.data.total_items})`}</h2>
          <div className="flex items-center gap-2">
            <Pages page={page} total={wells.data?.total_pages ?? 0} change={setPage} />
            <Button
              className="bg-primary px-3 text-primary-foreground hover:bg-primary/90"
              onClick={() => setCreating(true)}
            >
              <Plus size={14} />
              Create Well
            </Button>
          </div>
        </div>
        {wells.isPending ? (
          <p className="p-4" role="status">
            Loading wells…
          </p>
        ) : wells.isError ? (
          <LoadError error={wells.error} retry={() => wells.refetch()} />
        ) : wells.data.data.length === 0 ? (
          <p className="p-4 text-muted-foreground">No wells in this project yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Well</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {wells.data.data.map((well) => (
                <TableRow key={well.id}>
                  <TableCell className="font-medium">{well.name}</TableCell>
                  <TableCell>{well.type}</TableCell>
                  <TableCell>{well.designation?.replaceAll("_", " ") ?? "—"}</TableCell>
                  <TableCell>
                    <SetupActions row={well} project={project} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </>
  )
}
