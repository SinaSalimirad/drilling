import { useProject } from "../../lib/project-context"
import type { Snapshot } from "@drilling/contracts/pumps"
import { useQuery } from "@tanstack/react-query"
import { History, Pencil, Plus, RotateCcw } from "lucide-react"
import { useEffect, useState } from "react"
import { catalog } from "../../lib/project-wells"
import { fetchSettings, settingsKey } from "../units"
import { summary } from "./api"

export const views = ["Daily Operations", "Pump Register", "Configuration History"] as const
export type EditorRequest = {
  entity: Snapshot["entity"]
  row?: Snapshot
  mode: "edit" | "history" | "delete" | "restore"
  version_id?: string
}
export function usePumps(enabled: boolean, day: string) {
  const { api, projectId } = useProject()
  const [chosen, setChosen] = useState("")
  const [pumpId, setPump] = useState("")
  const [configId, setConfig] = useState("")
  const [view, setView] = useState<(typeof views)[number]>(views[0])
  const [dialog, open] = useState<EditorRequest>()
  useEffect(() => {
    if (!enabled) open(undefined)
  }, [enabled])
  const list = useQuery({
    queryKey: ["inventory-wells", projectId, "wellbore-catalog"],
    queryFn: ({ signal }) => catalog(api, signal),
    enabled,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const well = list.data?.wells.find((w) => w.id === chosen) ?? list.data?.wells[0]
  const wellId = well?.id ?? ""
  const ready = enabled && !!wellId && !list.isError
  const query = useQuery({
    queryKey: ["pumps", projectId, wellId, day],
    queryFn: ({ signal }) => summary(api, wellId, day, signal),
    enabled: ready,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const target = { scope: "pumps", owner_id: wellId } as const
  const settings = useQuery({
    queryKey: settingsKey(target),
    queryFn: ({ signal }) => fetchSettings(api, target, signal),
    enabled: ready,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const data = query.data
  const selected = data?.rows.find((r) => r.pump.id === pumpId) ?? data?.rows[0]
  const configs = data?.configurations.filter((c) => c.pump_id === selected?.pump.id) ?? []
  const config = configs.find((c) => c.id === configId) ?? selected?.configuration ?? configs[0]
  const current =
    view === views[0] ? selected?.operation : view === views[1] ? selected?.pump : config
  const blocked = !ready || !data || query.isError || settings.isError || !settings.data || !!dialog
  function edit(entity: Snapshot["entity"], row?: Snapshot) {
    if (row) setPump(row.entity === "mud_pump" ? row.id : row.pump_id)
    if (row?.entity === "pump_configuration") setConfig(row.id)
    open({ entity, row, mode: "edit" })
  }
  function history(row: Snapshot) {
    open({ entity: row.entity, row, mode: "history" })
  }
  const commands = [
    {
      label: "Pump register",
      commands: [
        {
          label: "New Pump",
          icon: Plus,
          run: () => edit("mud_pump"),
          disabled: blocked ? "Select a well" : undefined,
        },
        {
          label: "Edit Pump",
          icon: Pencil,
          run: () => edit("mud_pump", selected?.pump),
          disabled: blocked || !selected ? "Select a pump" : undefined,
        },
      ],
    },
    {
      label: "Configuration",
      commands: [
        {
          label: "New Configuration",
          icon: Plus,
          run: () => edit("pump_configuration"),
          disabled: blocked || !selected ? "Select a pump" : undefined,
        },
        {
          label: "Edit Configuration",
          icon: Pencil,
          run: () => edit("pump_configuration", config),
          disabled: blocked || !config || view !== views[2] ? "Select a configuration" : undefined,
        },
      ],
    },
    {
      label: "Daily operations",
      commands: [
        {
          label: selected?.operation ? "Edit Operation" : "Record Operation",
          icon: Pencil,
          run: () => edit("pump_operation", selected?.operation ?? undefined),
          disabled: blocked || !selected ? "Select a pump" : undefined,
        },
      ],
    },
    {
      label: "Versions",
      commands: [
        {
          label: "History",
          icon: History,
          run: () => current && history(current),
          disabled: blocked || !current ? "Select a saved record" : undefined,
        },
        {
          label: "Restore",
          icon: RotateCcw,
          run: () => current && history(current),
          disabled:
            blocked || !current || current.version === 1
              ? "Select a previous version in History"
              : undefined,
        },
      ],
    },
  ]
  return {
    well,
    day,
    list,
    wellId,
    setChosen,
    query,
    settings,
    selected,
    setPump,
    configs,
    config,
    setConfig,
    view,
    setView,
    dialog,
    open,
    commands,
    edit,
    history,
  }
}
export type PumpWorkspace = ReturnType<typeof usePumps>
