import { useProject } from "../../lib/project-context"
import type { UnitParams } from "@drilling/contracts/units"
import { Button } from "@drilling/ui/components/button"
import { useQuery } from "@tanstack/react-query"
import { Folder, Layers, Ruler, TowerControl } from "lucide-react"
import { type RefObject, useState } from "react"
import { catalog } from "../../lib/project-wells"
import { getSettings, message } from "./api"
import { settingsKey } from "./index"
import { SettingsForm } from "./settings-form"

type Guard = RefObject<(() => boolean) | null>
export default function UnitSettings({ canLeave }: { canLeave: Guard }) {
  const { api, projectId } = useProject()
  const list = useQuery({
    queryKey: ["inventory-wells", projectId, "wellbore-catalog"],
    queryFn: ({ signal }) => catalog(api, signal),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const [selection, setSelection] = useState<UnitParams>()
  if (!list.data)
    return list.isError ? (
      <p role="alert">
        {message(list.error)} <Button onClick={() => list.refetch()}>Retry</Button>
      </p>
    ) : (
      <p role="status">Loading project…</p>
    )
  const { project, wells } = list.data
  const target = selection ?? { scope: "project", owner_id: project.id }
  const well = wells.find((row) => row.id === target.owner_id)
  function item(scope: UnitParams["scope"], owner_id: string, label: string) {
    const Icon = scope === "project" ? Folder : scope === "well" ? TowerControl : Layers
    const selected = target.scope === scope && target.owner_id === owner_id
    return (
      <Button
        className="w-full justify-start text-left"
        aria-pressed={selected}
        title={label}
        onClick={() => {
          if (!selected && (!canLeave.current || canLeave.current()))
            setSelection({ scope, owner_id })
        }}
      >
        <Icon size={15} />
        <span className="truncate">{label}</span>
      </Button>
    )
  }
  return (
    <div className="flex h-full flex-col gap-3">
      <header className="flex flex-wrap items-center gap-3">
        <Ruler size={20} className="text-primary" />
        <h1 className="text-xl font-semibold">Unit Settings</h1>
        <span className="text-muted-foreground">
          {project.name}
          {well && ` / ${well.name}`}
          {target.scope === "geometry" && " / Geometry"}
          {target.scope === "pumps" && " / Mud Pumps"}
        </span>
      </header>
      <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(22rem,1fr)] gap-3 lg:grid-rows-1 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav
          aria-label="Unit settings scope"
          className="max-h-52 overflow-auto rounded-lg border bg-card p-2 lg:max-h-none"
        >
          <h2 className="px-2 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Scope
          </h2>
          {item("project", project.id, project.name)}
          <div className="ml-3 border-l pl-2">
            {wells.length === 0 && <p className="p-2 text-xs">No wells. Add one in Data → Well.</p>}
            {wells.map((row) => (
              <div key={row.id}>
                {item("well", row.id, row.name)}
                <div className="ml-3 border-l pl-2">
                  {item("geometry", row.id, "Geometry")}
                  {item("pumps", row.id, "Mud Pumps")}
                </div>
              </div>
            ))}
          </div>
        </nav>
        <ScopePanel key={target.scope + target.owner_id} target={target} canLeave={canLeave} />
      </div>
    </div>
  )
}

function ScopePanel({ target, canLeave }: { target: UnitParams; canLeave: Guard }) {
  const { api } = useProject()
  const query = useQuery({
    queryKey: settingsKey(target),
    queryFn: ({ signal }) => getSettings(api, target, signal),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  if (!query.data)
    return query.isError ? (
      <p role="alert">
        {message(query.error)} <Button onClick={() => query.refetch()}>Retry</Button>
      </p>
    ) : (
      <p role="status">Loading settings…</p>
    )
  return (
    <SettingsForm
      state={query.data}
      canLeave={canLeave}
      refresh={() => query.refetch({ throwOnError: true })}
    />
  )
}
