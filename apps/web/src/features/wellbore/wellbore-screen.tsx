import { Button } from "@drilling/ui/components/button"
import { useInfiniteQuery } from "@tanstack/react-query"
import {
  ChevronDown,
  ChevronRight,
  Folder,
  GitBranch,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  TowerControl,
} from "lucide-react"
import { useState } from "react"
import { listProjects, listWells, projectError } from "../projects"
import { GeometryDialog } from "./geometry-dialog"
import { GeometryTable } from "./geometry-table"
import { Schematic } from "./schematic"
import type { Workspace } from "./use-workspace"

function next(page: { page: number; total_pages: number }) {
  return page.page < page.total_pages ? page.page + 1 : undefined
}

function Branches({ w, parent }: { w: Workspace; parent: string | null }) {
  return (
    <ul className={parent ? "ml-3 border-l pl-1" : ""}>
      {w.bores
        .filter((b) => b.parent === parent)
        .map((b) => {
          const hidden = w.closed.includes(b.id)
          const children = w.bores.some((child) => child.parent === b.id)
          return (
            <li key={b.id}>
              <div className="flex items-center py-0.5">
                {children ? (
                  <Button
                    aria-expanded={!hidden}
                    aria-label={`Toggle ${b.name}`}
                    onClick={() =>
                      w.close(hidden ? w.closed.filter((id) => id !== b.id) : [...w.closed, b.id])
                    }
                  >
                    {hidden ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                  </Button>
                ) : (
                  <span className="w-6" />
                )}
                <Button
                  className="flex-1 justify-start text-xs"
                  aria-pressed={w.bore === b}
                  onClick={() => w.choose(b.id)}
                >
                  <GitBranch size={14} />
                  {b.name}
                </Button>
              </div>
              {!hidden && children && <Branches w={w} parent={b.id} />}
            </li>
          )
        })}
    </ul>
  )
}

function Divider({
  label,
  width,
  set,
  min,
  max,
  right = false,
}: {
  label: string
  width: number
  set: (value: number) => void
  min: number
  max: number
  right?: boolean
}) {
  function resize(value: number) {
    set(Math.round(Math.min(max, Math.max(min, value))))
  }
  return (
    <hr
      aria-label={label}
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      className="hidden h-full w-1.5 shrink-0 cursor-col-resize touch-none border-x bg-muted hover:bg-primary/40 lg:block"
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          resize(((right ? window.innerWidth - e.clientX : e.clientX) / window.innerWidth) * 100)
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault()
          resize(width + ((e.key === "ArrowRight") !== right ? 1 : -1))
        }
      }}
    />
  )
}

export default function WellboreScreen({ w }: { w: Workspace }) {
  const [left, setLeft] = useState(16)
  const [right, setRight] = useState(30)
  const projects = useInfiniteQuery({
    queryKey: ["wellbore-projects"],
    initialPageParam: 1,
    queryFn: ({ signal, pageParam }) => listProjects(pageParam, signal),
    getNextPageParam: next,
    retry: false,
  })
  const demo = w.project === "sample"
  const wells = useInfiniteQuery({
    queryKey: ["wellbore-wells", w.project],
    enabled: !demo,
    initialPageParam: 1,
    queryFn: ({ signal, pageParam }) => listWells(w.project, pageParam, signal),
    getNextPageParam: next,
    retry: false,
  })
  const rows = wells.data?.pages.flatMap((p) => p.data) ?? []
  const name = demo
    ? w.well === "sample"
      ? "SF-024"
      : "SF-025"
    : rows.find((row) => row.id === w.well)?.name
  const failed = projects.isError ? projects : wells.isError ? wells : null
  return (
    <main id="workspace" className="flex min-w-0 flex-1 flex-col overflow-auto">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-muted/60 px-3 py-2 text-xs">
        <Folder size={16} />
        <select
          aria-label="Project"
          className="control max-w-48"
          value={w.project}
          onChange={(e) => w.context(e.target.value, e.target.value === "sample" ? "sample" : "")}
        >
          <option value="sample">South Field · Sample</option>
          {projects.data?.pages
            .flatMap((p) => p.data)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.id.slice(0, 8)}
              </option>
            ))}
        </select>
        {projects.hasNextPage && (
          <Button onClick={() => projects.fetchNextPage()}>More projects</Button>
        )}
        <TowerControl size={16} />
        <select
          aria-label="Well"
          className="control max-w-48"
          disabled={!demo && !rows.length}
          value={w.well}
          onChange={(e) => w.context(w.project, e.target.value)}
        >
          {demo ? (
            <>
              <option value="sample">SF-024</option>
              <option value="blank">SF-025 · Draft</option>
            </>
          ) : (
            <option value="">
              {wells.isPending ? "Loading…" : rows.length ? "Select well" : "No wells"}
            </option>
          )}
          {rows.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name} · {row.id.slice(0, 8)}
            </option>
          ))}
        </select>
        {wells.hasNextPage && <Button onClick={() => wells.fetchNextPage()}>More wells</Button>}
        <GitBranch size={16} />
        <select
          className="control max-w-48"
          aria-label="Wellbore"
          disabled={!w.bore}
          value={w.bore?.id ?? ""}
          onChange={(e) => w.choose(e.target.value)}
        >
          {!w.bore && <option value="">No wellbore</option>}
          {w.bores.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        {failed && (
          <Button
            className="control"
            title={projectError(failed.error)}
            onClick={() => failed.refetch()}
          >
            Catalog unavailable · Retry
          </Button>
        )}
        <span className="ml-auto text-muted-foreground">
          {demo ? "Sample data" : "Local draft"} · Cleared on reload
        </span>
      </div>
      {!w.bore ? (
        <div className="m-auto grid justify-items-center gap-3 p-8">
          <GitBranch size={26} className="text-primary" />
          <p>
            {!name ? "Select a well to start a local draft." : `No local wellbores for ${name}`}
          </p>
          {name && (
            <Button className="control" onClick={() => w.edit("New wellbore")}>
              <Plus size={14} />
              New wellbore
            </Button>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {w.explorer ? (
            <>
              <aside
                className="max-h-52 shrink-0 overflow-auto bg-card lg:max-h-none lg:w-[var(--explorer)]"
                style={{ "--explorer": `${left}%` } as React.CSSProperties}
              >
                <div className="flex items-center justify-between border-b px-3 py-2 font-semibold">
                  Wellbores
                  <Button aria-label="Collapse explorer" onClick={() => w.toggleExplorer(false)}>
                    <PanelLeftClose size={16} />
                  </Button>
                </div>
                <div className="p-2">
                  <div className="flex items-center gap-2 px-2 py-2 font-medium">
                    <TowerControl size={15} />
                    {name}
                  </div>
                  <Branches w={w} parent={null} />
                  <Button
                    className="mt-3 text-xs text-primary"
                    onClick={() => w.edit("New sidetrack")}
                  >
                    <Plus size={14} />
                    New sidetrack
                  </Button>
                </div>
              </aside>
              <Divider label="Explorer width" width={left} min={12} max={25} set={setLeft} />
            </>
          ) : (
            <div className="border-r bg-card p-1">
              <Button aria-label="Open explorer" onClick={() => w.toggleExplorer(true)}>
                <PanelLeftOpen size={16} />
              </Button>
            </div>
          )}
          <div className="flex min-h-96 min-w-0 flex-1 lg:min-h-0">
            <GeometryTable w={w} />
          </div>
          <Divider label="Schematic width" right width={right} set={setRight} min={24} max={46} />
          <div
            className="h-[34rem] shrink-0 border-t lg:h-full lg:w-[var(--drawing)] lg:border-0"
            style={{ "--drawing": `${right}%` } as React.CSSProperties}
          >
            <Schematic w={w} />
          </div>
        </div>
      )}
      {w.editor && <GeometryDialog w={w} />}
    </main>
  )
}
