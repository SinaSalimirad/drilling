import { Button } from "@drilling/ui/components/button"
import { lazy, Suspense } from "react"
import { Pumps, type PumpWorkspace } from "../features/pumps"
import { UnitSettings } from "../features/units"
import type { View } from "./commands"
import { DateControls, type Selection } from "./context"

const Projects = lazy(() => import("../features/projects"))
const Products = lazy(() => import("../features/products"))
const Inventory = lazy(() => import("../features/inventory"))

export function Workspace({
  pumps,
  canLeave,
  selection,
  openGeometry,
  view,
  show,
}: {
  pumps: PumpWorkspace
  canLeave: React.RefObject<(() => boolean) | null>
  selection: Selection
  openGeometry: (wellId: string, boreId?: string) => void
  view: View
  show: (view: View) => void
}) {
  const { day } = selection
  if (view === "Mud Pumps")
    return (
      <main id="workspace" className="flex min-w-0 flex-1 flex-col overflow-auto p-4 lg:p-6">
        <Suspense fallback={<p role="status">Loading pumps…</p>}>
          <Pumps
            w={pumps}
            canLeave={canLeave}
            dateControls={<DateControls selection={selection} />}
          />
        </Suspense>
      </main>
    )
  if (view === "Unit Settings") {
    return (
      <main id="workspace" className="min-w-0 flex-1 overflow-auto p-4 lg:p-6">
        <Suspense fallback={<p role="status">Loading unit settings…</p>}>
          <UnitSettings canLeave={canLeave} />
        </Suspense>
      </main>
    )
  }
  if (view === "Project" || view === "Well") {
    return (
      <main
        id="workspace"
        className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden @container"
      >
        <Suspense fallback={<p role="status">Loading project data…</p>}>
          <Projects
            view={view}
            selection={selection}
            dateControls={<DateControls selection={selection} />}
            openGeometry={openGeometry}
            show={(next, wellId) => {
              if (next === "Mud Pumps" && wellId) pumps.setChosen(wellId)
              show(next)
            }}
          />
        </Suspense>
      </main>
    )
  }
  if (view === "Inventory") {
    return (
      <main
        id="workspace"
        className="flex min-w-0 flex-1 flex-col overflow-auto p-4 @container lg:p-6"
      >
        <Suspense fallback={<p role="status">Loading inventory…</p>}>
          <Inventory
            target={selection.target}
            day={day}
            dateControls={<DateControls selection={selection} />}
          />
        </Suspense>
      </main>
    )
  }
  if (view === "Product") {
    return (
      <main id="workspace" className="min-w-0 flex-1 overflow-auto p-4 @container lg:p-6">
        <Suspense fallback={<p role="status">Loading products…</p>}>
          <Products />
        </Suspense>
      </main>
    )
  }
  return (
    <main id="workspace" className="min-w-0 flex-1 overflow-auto p-4 lg:p-6">
      <section className="panel p-6">
        <h1 className="font-semibold">{view}</h1>
        <p className="my-3 text-muted-foreground">
          This view is not connected to saved records yet.
        </p>
        <Button className="control" onClick={() => show("Project")}>
          Open projects
        </Button>
        <Button className="control ml-2" onClick={() => show("Well")}>
          Manage wells
        </Button>
      </section>
    </main>
  )
}
