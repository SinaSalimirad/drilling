import { Button } from "@drilling/ui/components/button"
import { DropdownMenu, MenuItem } from "@drilling/ui/components/dropdown-menu"
import {
  ArrowLeft,
  ChartNoAxesCombined,
  ChevronDown,
  FileSearch,
  FlaskConical,
  Layers,
  Maximize2,
  Minimize2,
  PanelRight,
  Table2,
} from "lucide-react"
import { lazy, Suspense, useState } from "react"
import { Pumps, type PumpWorkspace } from "../features/pumps"
import { UnitSettings } from "../features/units"
import type { View } from "./commands"
import { DateControls, displayDay, type Selection } from "./context"
import { Schematic } from "./schematic"

const Projects = lazy(() => import("../features/projects"))
const Products = lazy(() => import("../features/products"))
const Inventory = lazy(() => import("../features/inventory"))

const times = ["00:00", "06:00", "12:00", "18:00"]
const readings = [
  ["Mud weight", "ppg", [10.2, 10.3, 10.3, 10.5]],
  ["Funnel viscosity", "s/qt", [48, 51, 49, 53]],
  ["Plastic viscosity", "cP", [21, 19, 23, 24]],
  ["Yield point", "lb/100 ft²", [16, 18, 17, 19]],
  ["Gel strength · 10 s", "lb/100 ft²", [5, 6, 6, 7]],
  ["Gel strength · 10 min", "lb/100 ft²", [9, 11, 10, 12]],
  ["API filtrate", "mL", [6.8, 6.4, 6.5, 6.2]],
  ["pH", "—", [9.4, 9.6, 9.5, 9.5]],
  ["Chlorides", "mg/L", [3200, 3200, 3400, 3500]],
  ["Sand content", "%", [0.4, 0.3, 0.4, 0.3]],
  ["Solids content", "%", [12.1, 12.4, 12.3, 12.6]],
  ["Temperature", "°F", [112, 118, 124, 121]],
] as const

function Trend({ values, large = false }: { values: readonly number[]; large?: boolean }) {
  const low = Math.min(...values)
  const range = Math.max(...values) - low || 1
  const points = values.map((value, i) => [4 + i * 24, 21 - ((value - low) / range) * 16])
  return (
    <svg viewBox="0 0 80 26" className={large ? "w-full" : "ml-auto w-18"} aria-hidden="true">
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth={large ? 0.65 : 1.75}
      />
      {points.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={large ? 1 : 2.1} fill="currentColor" />
      ))}
    </svg>
  )
}

function Properties({ trends, show }: { trends: boolean; show: (view: View) => void }) {
  const [metric, setMetric] = useState(0)
  const [, unit, values] = readings[metric]
  return (
    <section className="panel min-w-0">
      <div className="panel-heading">
        <FlaskConical />
        {trends ? "Property trends" : "Mud properties"}
        <DropdownMenu
          label="Property view"
          className="control ml-auto text-xs font-medium"
          trigger={
            <>
              {trends ? <ChartNoAxesCombined /> : <Table2 />}
              {trends ? "Trends" : "Table"}
              <ChevronDown />
            </>
          }
        >
          <MenuItem onClick={() => show("Mud properties")}>Table</MenuItem>
          <MenuItem onClick={() => show("Trends")}>Trends</MenuItem>
        </DropdownMenu>
      </div>
      {trends ? (
        <div className="p-6">
          <select
            aria-label="Property"
            className="control mb-6"
            value={metric}
            onChange={(event) => setMetric(event.target.selectedIndex)}
          >
            {readings.map(([label], index) => (
              <option key={label} value={index}>
                {label}
              </option>
            ))}
          </select>
          <div className="mx-auto max-w-3xl text-primary">
            <Trend values={values} large />
            <div className="flex justify-between">
              {times.map((time, i) => (
                <div className="text-center" key={time}>
                  <strong>
                    {values[i]} {unit}
                  </strong>
                  <div className="text-muted-foreground">{time}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-auto">
          <table
            aria-label="Mud properties by time"
            className="mud-properties w-full whitespace-nowrap text-right"
          >
            <thead>
              <tr>
                <th className="text-left">Property</th>
                <th className="text-left">Unit</th>
                {times.map((t) => (
                  <th key={t}>{t}</th>
                ))}
                <th className="pr-6">Trend</th>
              </tr>
            </thead>
            <tbody>
              {readings.map(([property, unit, values], i) => (
                <tr key={property}>
                  <th scope="row" className="text-left">
                    {property}
                  </th>
                  <td className="text-left text-muted-foreground">{unit}</td>
                  {values.map((value, j) => (
                    <td key={times[j]}>{value.toLocaleString("en-US")}</td>
                  ))}
                  <td>
                    <button
                      type="button"
                      className="block w-full text-primary"
                      aria-label={`View ${property} trend`}
                      title={`View ${property} trend`}
                      onClick={() => {
                        setMetric(i)
                        show("Trends")
                      }}
                    >
                      <Trend values={values} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export function WellDetails({ selection }: { selection: Selection }) {
  const { project, well, bore, day } = selection
  return (
    <dl className="space-y-4">
      {[
        ["Project", project.name],
        ["Well", well.name],
        ["Wellbore", bore],
        ["Operational date", displayDay(day)],
        ["Unit system", "Oilfield"],
        ["Access", "Read-only preview"],
      ].map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Workspace({
  pumps,
  canLeave,
  selection,
  view,
  show,
  inspector,
  toggleInspector,
}: {
  pumps: PumpWorkspace
  canLeave: React.RefObject<(() => boolean) | null>
  selection: Selection
  view: View
  show: (view: View) => void
  inspector: boolean
  toggleInspector: () => void
}) {
  const report = view === "Daily report"
  const diagram = view === "Well schematic"
  const { hasPreview, bore, well, day } = selection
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
      <main id="workspace" className="min-w-0 flex-1 overflow-auto p-4 @container lg:p-6">
        <Suspense fallback={<p role="status">Loading project data…</p>}>
          <Projects view={view} show={show} />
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
          <Inventory day={day} dateControls={<DateControls selection={selection} />} />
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
    <main id="workspace" className="min-w-0 flex-1 overflow-auto p-4 @container lg:p-6">
      <div className="mb-5 flex shrink-0 flex-wrap items-center gap-3">
        {!report && (
          <Button aria-label="Back to daily report" onClick={() => show("Daily report")}>
            <ArrowLeft size={18} />
          </Button>
        )}
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight">
              {report ? "Daily Mud Report" : view}
            </h1>
            <span className="rounded-md border bg-card px-2 py-0.5 text-xs text-muted-foreground">
              Preview
            </span>
          </div>
          <div className="mt-1 text-muted-foreground">
            {well.name}　/　{bore}　/　{displayDay(day)}
          </div>
        </div>
        <Button
          className="control ml-auto print:hidden"
          aria-pressed={inspector}
          onClick={toggleInspector}
        >
          <PanelRight size={16} />
          Inspector
        </Button>
      </div>
      {!hasPreview ? (
        <section className="panel grid justify-items-center gap-4 p-12 text-center">
          <FileSearch size={30} />
          <p>
            No example report for {well.name} on {displayDay(day)}.
          </p>
          <Button className="control" onClick={selection.reset}>
            Return to example report
          </Button>
        </section>
      ) : (
        <div
          className={
            report ? "grid items-start gap-4 @min-[960px]:grid-cols-[minmax(0,1fr)_29%]" : "grid"
          }
        >
          {!diagram && <Properties trends={view === "Trends"} show={show} />}
          {(report || diagram) && (
            <section className="panel">
              <div className="panel-heading">
                <Layers />
                Well schematic
                <Button
                  className="ml-auto"
                  title={diagram ? "Restore report" : "Expand schematic"}
                  aria-label={diagram ? "Restore report" : "Expand schematic"}
                  onClick={() => show(diagram ? "Daily report" : "Well schematic")}
                >
                  {diagram ? <Minimize2 /> : <Maximize2 />}
                </Button>
              </div>
              <div className={diagram ? "h-[62vh]" : "h-122.25"}>
                {bore === "Main bore" ? (
                  <Schematic />
                ) : (
                  <p className="p-6 text-muted-foreground">No schematic for {bore}.</p>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  )
}
