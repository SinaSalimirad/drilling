import { Columns2, Folder } from "lucide-react"
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react"
import { projectApi } from "../lib/api"
import { ProjectContext } from "../lib/project-context"
import { usePumps } from "../features/pumps"
import { useWellbore, Wellbore } from "../features/wellbore"
import {
  type Command,
  commandGroups,
  type DialogName,
  type Module,
  modules,
  type View,
} from "./commands"
import { displayDay, localDay, useContextSelection } from "./context"
import { Header, Palette } from "./header"
import { type Layout, Ribbon } from "./ribbon"
import { Workspace } from "./workspace"

const Dialog = lazy(async () => ({
  default: (await import("@drilling/ui/components/dialog")).Dialog,
}))

type ShellProps = { active: Module; select: (tab: Module) => void }
export function Shell(props: ShellProps) {
  const selection = useContextSelection()
  const projectId = selection.target?.projectId ?? ""
  const project = useMemo(() => ({projectId, api: projectApi(projectId)}), [projectId])
  return <ProjectContext.Provider value={project}>
    <ShellContent {...props} selection={selection} />
  </ProjectContext.Provider>
}
function ShellContent({active, select, selection}: ShellProps & {selection: ReturnType<typeof useContextSelection>}) {
  const geometry = active === "Geometry"
  const studio = useWellbore(geometry && !!selection.target)
  const [layout, setLayout] = useState<Layout>("Expanded")
  const [view, setView] = useState<View>(active === "Equipment" ? "Mud Pumps" : "Project")
  const pumps = usePumps(!!selection.target && !geometry && view === "Mud Pumps", selection.day)
  const canLeave = useRef<(() => boolean) | null>(null)
  function show(next: View) {
    if (view !== next && canLeave.current && !canLeave.current()) return false
    setView(next)
    return true
  }
  function selectModule(tab: Module) {
    if (tab === "Equipment" && view !== "Mud Pumps") {
      if (!show("Mud Pumps")) return
    }
    select(tab)
  }
  const [dialog, open] = useState<DialogName | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const close = () => open(null)
  function navigate(next: View) {
    if (!show(next)) return
    if (next === "Mud Pumps") select("Equipment")
    else if (geometry) select("Home")
  }
  const groups = commandGroups({
    pumpCommands: view === "Mud Pumps" && !geometry ? pumps.commands : undefined,
    view,
    show: navigate,
    geometry: geometry ? studio : undefined,
    openGeometry: () => selectModule("Geometry"),
    dialog: open,
    today: () => selection.setDay(localDay()),
  })
  const commands: Command[] = modules.map((tab) => ({
    label: tab,
    icon: Columns2,
    run: () => selectModule(tab),
  }))
  for (const group of geometry ? groups.Geometry : Object.values(groups).flat()) {
    for (const command of group.commands) {
      if (!commands.some((item) => item.label === command.label)) commands.push(command)
    }
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (dialog || (event.target instanceof Element && event.target.closest('[role="dialog"]')))
        return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k")
        open("Search commands")
      else if (event.ctrlKey && event.key === "F1")
        setLayout(layout === "Collapsed" ? "Expanded" : "Collapsed")
      else if (event.altKey && event.key.toLowerCase() === "e" && geometry)
        studio.toggleExplorer(!studio.explorer)
      else return
      event.preventDefault()
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  })
  const { day } = selection
  return (
    <div className="flex h-dvh flex-col text-[13px] tabular-nums">
      <a href="#workspace" className="sr-only focus:not-sr-only">
        Skip to workspace
      </a>
      <Header open={open} />
      <Ribbon
        active={active}
        groups={groups[active]}
        select={selectModule}
        layout={layout}
        setLayout={setLayout}
      />
      {!selection.target && (geometry || view === "Product" || view === "Inventory" || view === "Unit Settings" || view === "Mud Pumps") ? (
        <main id="workspace" className="flex-1 p-6">
          <p className="mb-3">Select a project to open {geometry ? "Geometry" : view}.</p>
          <button type="button" className="control" onClick={() => navigate("Project")}>Open projects</button>
        </main>
      ) : geometry ? (
        <Suspense fallback={<p role="status">Loading wellbores…</p>}>
          <Wellbore w={studio} />
        </Suspense>
      ) : (
        <Workspace
          pumps={pumps}
          canLeave={canLeave}
          view={view}
          show={navigate}
          openGeometry={(wellId, boreId) => {
            if (canLeave.current?.() === false) return
            studio.context(wellId, boreId)
            selectModule("Geometry")
          }}
          selection={selection}
        />
      )}
      <footer className="flex h-7.5 shrink-0 items-center gap-4 overflow-x-auto whitespace-nowrap border-t bg-card px-4 text-xs text-muted-foreground">
        {geometry ? (
          <>
            <span>Wellbore · {studio.bore?.name ?? "No bore selected"}</span>
            <span>MD · {studio.units.depth}</span>
            <span>Diameter · {studio.units.diameter}</span>
          </>
        ) : (
          <span>
            <Folder />
            {view === "Inventory"
              ? "Well inventory"
              : view === "Product"
                ? "Product catalog"
                : view}
          </span>
        )}
        <span className="ml-auto">
          {geometry
            ? "Conceptual geometry · Not for calculations"
            : view === "Product"
              ? "Project products"
              : view === "Inventory" || view === "Mud Pumps"
                ? displayDay(day)
                : ""}
        </span>
      </footer>
      {dialog && (
        <Suspense fallback={null}>
          <Dialog
            key={dialog}
            initialFocus={dialog === "Search commands" ? search : undefined}
            title={dialog}
            onClose={close}
          >
            {dialog === "Search commands" && (
              <Palette search={search} commands={commands} close={close} />
            )}
            {dialog === "Profile" && "Not signed in"}
            {dialog === "Notifications" && "Notifications are unavailable."}
            {dialog === "Settings" && (
              <div className="grid gap-3">
                <label>
                  Ribbon layout{" "}
                  <select
                    value={layout}
                    onChange={(event) => {
                      const mode = event.target.value
                      if (mode === "Expanded" || mode === "Compact" || mode === "Collapsed")
                        setLayout(mode)
                    }}
                  >
                    {["Expanded", "Compact", "Collapsed"].map((mode) => (
                      <option key={mode}>{mode}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {dialog === "Help" && (
              <div className="space-y-3">
                <p>
                  Start in Data → Project, then select Wells to add a well. Use Geometry to manage
                  wellbores.
                </p>
                <p>
                  Ctrl K · Search commands
                  <br />
                  Ctrl F1 · Toggle ribbon
                  <br />
                  Alt E · Wellbore explorer in Geometry
                </p>
              </div>
            )}
          </Dialog>
        </Suspense>
      )}
    </div>
  )
}
