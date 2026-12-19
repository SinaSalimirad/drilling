import { Button } from "@drilling/ui/components/button"
import {
  CalendarDays,
  Columns2,
  Folder,
  PanelLeftOpen,
  PanelRightClose,
  Ruler,
  Unplug,
} from "lucide-react"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { usePumps } from "../features/pumps"
import { useWellbore, Wellbore } from "../features/wellbore"
import {
  type Command,
  commandGroups,
  type DialogName,
  isDataView,
  type Module,
  modules,
  type View,
} from "./commands"
import { ContextBar, displayDay, Explorer, localDay, useContextSelection } from "./context"
import { Header, Palette } from "./header"
import { type Layout, Ribbon } from "./ribbon"
import { WellDetails, Workspace } from "./workspace"

const Dialog = lazy(async () => ({
  default: (await import("@drilling/ui/components/dialog")).Dialog,
}))

const previewProfile = {
  organization_name: "Drilling Demo",
  username: "demo_owner",
}

export function Shell({
  active,
  select,
  canPrint,
}: {
  active: Module
  select: (tab: Module) => void
  canPrint: boolean
}) {
  const geometry = active === "Geometry"
  const studio = useWellbore(geometry)
  const selection = useContextSelection()
  const [layout, setLayout] = useState<Layout>("Expanded")
  const [explorer, setExplorer] = useState(() => window.innerWidth >= 1024)
  const [inspector, setInspector] = useState(false)
  const [width, setWidth] = useState(260)
  const [view, setView] = useState<View>(active === "Equipment" ? "Mud Pumps" : "Daily report")
  const pumps = usePumps(!geometry && view === "Mud Pumps", selection.day)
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
  const projectView = isDataView(view)
  const [dialog, open] = useState<DialogName | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const close = () => open(null)
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 1023px)")
    function closeOverlays() {
      if (narrow.matches) {
        setExplorer(false)
        setInspector(false)
      }
    }
    narrow.addEventListener("change", closeOverlays)
    return () => narrow.removeEventListener("change", closeOverlays)
  }, [])
  function toggleExplorer() {
    if (geometry) return studio.toggleExplorer(!studio.explorer)
    if (projectView) return
    if (window.innerWidth < 1024) setInspector(false)
    setExplorer((value) => !value)
  }
  function toggleInspector() {
    if (geometry) return
    if (projectView) return
    if (window.innerWidth < 1024) setExplorer(false)
    setInspector((value) => !value)
  }
  const groups = commandGroups({
    pumpCommands: view === "Mud Pumps" && !geometry ? pumps.commands : undefined,
    view,
    show: (next) => {
      if (!show(next)) return
      if (next === "Mud Pumps") select("Equipment")
      else if (geometry) select("Home")
    },
    geometry: geometry ? studio : undefined,
    hasPreview: selection.hasPreview,
    explorer,
    inspector,
    toggleExplorer,
    toggleInspector,
    dialog: open,
    today: () => selection.setDay(localDay()),
    canPrint,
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
      else if (event.altKey && event.key.toLowerCase() === "e") toggleExplorer()
      else if (event.altKey && event.key.toLowerCase() === "i") toggleInspector()
      else if (event.key === "Escape" && window.innerWidth < 1024) {
        setExplorer(false)
        setInspector(false)
      } else return
      event.preventDefault()
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  })
  const { project, well, day } = selection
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
      {geometry ? (
        <Suspense fallback={<p role="status">Loading wellbores…</p>}>
          <Wellbore w={studio} />
        </Suspense>
      ) : (
        <>
          {!projectView && <ContextBar selection={selection} />}
          <div className="relative flex min-h-40 flex-1">
            {projectView ? null : explorer ? (
              <aside aria-label="Project Explorer" className="side-panel left-0 w-56 border-r">
                <Explorer selection={selection} close={toggleExplorer} />
              </aside>
            ) : (
              <div className="border-r bg-card p-1">
                <Button aria-label="Open explorer" title="Open explorer" onClick={toggleExplorer}>
                  <PanelLeftOpen size={17} />
                </Button>
              </div>
            )}
            <Workspace
              pumps={pumps}
              canLeave={canLeave}
              view={view}
              show={show}
              selection={selection}
              inspector={inspector}
              toggleInspector={toggleInspector}
            />
            {!projectView && inspector && (
              <aside
                aria-label="Inspector"
                className="side-panel right-0 border-l"
                style={{ width }}
              >
                <div className="flex h-12 items-center justify-between border-b px-4 font-semibold">
                  Inspector
                  <Button aria-label="Close inspector" onClick={toggleInspector}>
                    <PanelRightClose size={16} />
                  </Button>
                </div>
                <div className="p-5">
                  <WellDetails selection={selection} />
                  <label className="mt-8 block text-xs text-muted-foreground">
                    Panel width
                    <input
                      className="mt-2 block w-full accent-primary"
                      type="range"
                      min="220"
                      max="420"
                      value={width}
                      onChange={(event) => setWidth(event.target.valueAsNumber)}
                    />
                  </label>
                </div>
              </aside>
            )}
          </div>
        </>
      )}
      <footer className="flex h-7.5 shrink-0 items-center gap-4 overflow-x-auto whitespace-nowrap border-t bg-card px-4 text-xs text-muted-foreground">
        {geometry ? (
          <>
            <span>
              {studio.demo ? "Sample" : "Wellbore"} · {studio.bore?.name ?? "No bore selected"}
            </span>
            <span>MD · {studio.units.depth}</span>
            <span>Diameter · {studio.units.diameter}</span>
          </>
        ) : projectView ? (
          <span>
            <Folder />
            {view === "Inventory"
              ? "Well inventory"
              : view === "Product"
                ? "Product catalog"
                : view}
          </span>
        ) : (
          <>
            <span>
              <Unplug />
              Disconnected
            </span>
            <span>
              <Folder />
              {project.name} / {well.name}
            </span>
            <span>
              <CalendarDays />
              {displayDay(day)}
            </span>
          </>
        )}
        <span className="ml-auto">
          <Ruler />
          {geometry || view === "Mud Pumps" || view === "Unit Settings" ? "Units" : "Oilfield"}
        </span>
        <span>
          {geometry
            ? "Conceptual geometry · Not for calculations"
            : view === "Product"
              ? "Project products"
              : view === "Inventory" || view === "Mud Pumps"
                ? displayDay(day)
                : projectView
                  ? "Project data"
                  : "Read-only preview"}
        </span>
      </footer>
      {dialog && (
        <Suspense fallback={null}>
          <Dialog
            key={dialog}
            initialFocus={dialog === "Search commands" ? search : undefined}
            title={
              dialog === "Open project" || dialog === "Well details"
                ? `${dialog} · Report sample`
                : dialog
            }
            onClose={close}
          >
            {dialog === "Search commands" && (
              <Palette search={search} commands={commands} close={close} />
            )}
            {dialog === "Open project" && (
              <Explorer
                selection={{
                  ...selection,
                  select: (...args) => {
                    selection.select(...args)
                    close()
                  },
                }}
              />
            )}
            {dialog === "Well details" && <WellDetails selection={selection} />}
            {dialog === "Profile" &&
              (import.meta.env.DEV ? (
                <>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                    <dt className="text-muted-foreground">Organization</dt>
                    <dd className="font-medium">{previewProfile.organization_name}</dd>
                    <dt className="text-muted-foreground">Username</dt>
                    <dd className="font-medium">{previewProfile.username}</dd>
                  </dl>
                  <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
                    Local preview · Not signed in
                  </p>
                </>
              ) : (
                "Guest · Read-only preview"
              ))}
            {dialog === "Notifications" && "No notifications in this preview."}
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
                <Button
                  aria-pressed={geometry ? studio.explorer : explorer}
                  onClick={toggleExplorer}
                >
                  {geometry ? "Wellbore explorer" : "Project Explorer"}
                </Button>
                <Button
                  disabled={geometry}
                  aria-pressed={!geometry && inspector}
                  onClick={toggleInspector}
                >
                  Inspector
                </Button>
              </div>
            )}
            {dialog === "Help" && (
              <div className="space-y-3">
                <p>
                  Select a tab to change commands. Choose a wellbore in the explorer or use the
                  selectors above the report.
                </p>
                <p>All measurements and diagrams are illustrative. No data is saved.</p>
                <p>
                  Ctrl K · Search commands
                  <br />
                  Ctrl F1 · Toggle ribbon
                  <br />
                  Alt E · Explorer
                  <br />
                  Alt I · Inspector
                </p>
              </div>
            )}
          </Dialog>
        </Suspense>
      )}
    </div>
  )
}
