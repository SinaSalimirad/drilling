import { Button } from "@drilling/ui/components/button"
import {
  CalendarDays,
  ClipboardList,
  Folder,
  Gauge,
  History,
  ListTree,
  RefreshCw,
  TowerControl,
  TriangleAlert,
} from "lucide-react"
import type { ReactNode, RefObject } from "react"
import { message } from "./api"
import { PumpDialog } from "./pump-dialog"
import { PumpTables } from "./pump-tables"
import { type PumpWorkspace, views } from "./use-pumps"

const icons = [CalendarDays, ClipboardList, ListTree]

export default function Pumps({
  w,
  dateControls,
  canLeave,
}: {
  w: PumpWorkspace
  dateControls: ReactNode
  canLeave: RefObject<(() => boolean) | null>
}) {
  const { list, wellId, query, settings, view } = w
  const error = list.error ?? query.error ?? settings.error
  const data = query.data
  const prefs = settings.data?.effective
  const refreshing = list.isFetching || query.isFetching || settings.isFetching
  function refresh() {
    void list.refetch()
    if (wellId) {
      void query.refetch()
      void settings.refetch()
    }
  }
  return (
    <section aria-label="Mud Pumps" className="flex min-h-[26rem] flex-1 flex-col gap-3">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Gauge size={22} className="text-primary" />
          <h1 className="text-xl font-semibold tracking-tight">Mud Pumps</h1>
        </div>
        <span className="flex items-center gap-1.5 border-l pl-3 text-muted-foreground">
          <Folder size={15} />
          {list.data?.project.name ?? "Project"}
        </span>
        <label className="flex items-center gap-2">
          <TowerControl size={16} className="text-muted-foreground" />
          <select
            aria-label="Well"
            className="control max-w-[55vw] font-medium"
            value={wellId}
            disabled={!wellId || list.isError}
            onChange={(e) => w.setChosen(e.target.value)}
          >
            {!wellId && (
              <option value="">{list.isPending ? "Loading wells…" : "No well selected"}</option>
            )}
            {list.data?.wells.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
        </label>
        {dateControls}
        <Button
          className="control"
          disabled={refreshing}
          onClick={refresh}
          aria-label="Refresh"
          title="Refresh pump data"
        >
          <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
        </Button>
      </header>
      <div className="panel flex min-h-0 flex-1 flex-col">
        <nav
          aria-label="Pump views"
          className="flex shrink-0 gap-4 overflow-x-auto border-b px-4 sm:gap-6"
        >
          {views.map((v, i) => {
            const Icon = icons[i]
            return (
              <button
                type="button"
                className="flex shrink-0 items-center gap-2 border-b-2 border-transparent py-3 font-medium text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary"
                key={v}
                aria-pressed={view === v}
                onClick={() => w.setView(v)}
              >
                <Icon size={16} />
                {v}
              </button>
            )
          })}
        </nav>
        {error ? (
          <div
            role="alert"
            className="m-auto flex max-w-md flex-col items-center gap-3 p-6 text-center"
          >
            <TriangleAlert className="text-warning" />
            <strong>
              {list.isError
                ? "Wells unavailable"
                : settings.isError
                  ? "Unit settings unavailable"
                  : "Pump data unavailable"}
            </strong>
            <p>{message(error)}</p>
            <Button className="control" onClick={refresh}>
              Retry
            </Button>
          </div>
        ) : !list.isPending && !wellId ? (
          <p className="m-auto p-6">Add a well in Data → Well to register pumps.</p>
        ) : !data || !prefs ? (
          <p role="status" className="m-auto p-6">
            Loading pumps…
          </p>
        ) : (
          <>
            <PumpTables w={w} data={data} preferences={prefs} />
            {data.deleted.length > 0 && (
              <details className="max-h-36 overflow-auto border-t p-3">
                <summary>Deleted records ({data.deleted.length})</summary>
                {data.deleted.map((row) => (
                  <Button key={row.id} onClick={() => w.history(row)}>
                    <History size={14} />
                    {row.entity === "mud_pump"
                      ? row.name
                      : `${data.rows.find((r) => r.pump.id === row.pump_id)?.pump.name ?? row.pump_id} · ${row.entity === "pump_configuration" ? row.effective_date : row.operational_date}`}{" "}
                    · v{row.version}
                  </Button>
                ))}
              </details>
            )}
          </>
        )}
      </div>
      {w.dialog && prefs && (
        <PumpDialog
          key={w.dialog.mode}
          w={w}
          request={w.dialog}
          preferences={prefs}
          canLeave={canLeave}
        />
      )}
    </section>
  )
}
