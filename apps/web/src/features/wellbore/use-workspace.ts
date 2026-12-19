import { useProject } from "../../lib/project-context"
import type { GeometryRecord } from "@drilling/contracts/geometry"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { fetchSettings, settingsKey } from "../units"
import { type Bore, lineage, type Section, section } from "./geometry"
import { measurements } from "./measurements"

export type Editor =
  | "New wellbore"
  | "New sidetrack"
  | "Add section"
  | "Edit section"
  | "Remove section"
  | "Section history"
  | "Rename wellbore"
  | "Wellbore history"
export function useWorkspace(active: boolean) {
  const { api, projectId } = useProject()
  const [selectedWell, setWell] = useState("")
  const catalogQuery = useQuery({
    queryKey: ["inventory-wells", projectId, "wellbore-catalog"],
    enabled: active,
    queryFn: async ({ signal }) => (await import("./api")).catalog(api, signal),
    retry: false,
  })
  const wells = catalogQuery.data?.wells ?? []
  const firstWell = wells[0]?.id
  useEffect(() => {
    if (firstWell && !wells.some((well) => well.id === selectedWell)) setWell(firstWell)
  }, [selectedWell, firstWell, wells])
  const current = wells.find((row) => row.id === selectedWell)
  const well = current?.id ?? ""
  const [asOf, setAsOf] = useState<string>()
  const tree = useQuery({
    queryKey: asOf ? ["recorded-wellbores", well, asOf] : ["wellbores", well],
    enabled: active && !!well && !catalogQuery.isError,
    queryFn: async ({ signal }) => (await import("./api")).hierarchy(api, well, signal, asOf),
    retry: false,
  })
  const target = { scope: "geometry", owner_id: well } as const
  const preferences = useQuery({
    queryKey: settingsKey(target),
    enabled: active && !!well,
    queryFn: ({ signal }) => fetchSettings(api, target, signal),
    retry: false,
  })
  const units = measurements(preferences.data?.effective)
  const ready = !!well && tree.isSuccess && catalogQuery.isSuccess && preferences.isSuccess

  type Selection = { boreId: string; sectionId: string }
  const [selections, setSelections] = useState<Record<string, Selection>>({})
  const selection = selections[well] ?? { boreId: "", sectionId: "" }
  const { sectionId } = selection
  const bores: Bore[] = (tree.data ?? []).map((row) => ({
    id: row.id,
    parent: row.parent_wellbore_id,
    name: row.name,
    kickoff: row.kickoff_md_ft,
  }))
  const boreId =
    bores.find((b) => b.id === selection.boreId)?.id ??
    bores.find((b) => b.parent === null)?.id ??
    ""
  const saved = tree.data?.find((row) => row.id === boreId)
  const bore = bores.find((b) => b.id === boreId)
  const path = lineage(bores, bore)

  const [record, setRecord] = useState<GeometryRecord>()
  const geometry = useQuery({
    queryKey: ["geometry", well, boreId, asOf ?? null],
    enabled: active && ready && !!boreId,
    queryFn: async ({ signal }) =>
      (await import("./geometry-api")).loadGeometry(api, well, boreId, signal, asOf),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const live = geometry.isSuccess ? geometry.data : undefined
  const sections = live ? [...live.owned, ...live.inherited].map(section) : []
  const canWrite = ready && !asOf && !!live
  function showHistory(row: GeometryRecord) {
    setRecord(row)
    edit("Section history")
  }
  function viewAt(at?: string) {
    edit(null)
    setAsOf(at)
    fit()
  }
  const selected = sections.find((s) => s.id === sectionId)
  const [editor, edit] = useState<Editor | null>(null)
  useEffect(() => {
    if (!active) edit(null)
  }, [active])
  const [collapsed, fold] = useState<string[]>([])
  const [closed, close] = useState<string[]>([])
  const [explorer, toggleExplorer] = useState(true)
  const [full, setFull] = useState(false)
  const [depth, setDepth] = useState(true)
  const [grid, setGrid] = useState(true)
  const [layers, setLayers] = useState({ Actual: true, Planned: true })
  const [camera, move] = useState({ x: 0, y: 0, zoom: 1 })
  function fit() {
    move({ x: 0, y: 0, zoom: 1 })
  }
  function update(change: Partial<Selection>) {
    setSelections((prev) => ({ ...prev, [well]: { ...selection, ...change } }))
  }
  function context(wellId: string, boreId?: string) {
    if (boreId) setSelections((prev) => ({ ...prev, [wellId]: { boreId, sectionId: "" } }))
    edit(null)
    setAsOf(undefined)
    setWell(wellId)
    fold([])
    close([])
    fit()
  }
  function choose(id: string, record?: Section) {
    const first = record ?? sections.find((s) => s.owner === id)
    update({ boreId: id, sectionId: first?.id ?? "" })
    fold([])
    close([])
    fit()
    if (first) setLayers((prev) => ({ ...prev, [first.layer]: true }))
  }
  function pick(record: Section, fromDrawing = false) {
    update({ sectionId: record.id })
    fold(collapsed.filter((id) => id !== record.owner))
    setLayers((prev) => ({ ...prev, [record.layer]: true }))
    if (!fromDrawing) {
      fit()
      setFull(false)
    }
    requestAnimationFrame(() =>
      document
        .getElementById(`geometry-${record.id}`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
    )
  }
  return {
    ready,
    units,
    preferences,
    saved,
    tree,
    catalogQuery,
    current,
    well,
    context,
    bores,
    bore,
    path,
    effective: sections,
    selected,
    geometry,
    live,
    canWrite,
    asOf,
    viewAt,
    record,
    showHistory,
    editable: canWrite && selected?.owner === boreId,
    editor,
    edit,
    collapsed,
    fold,
    closed,
    close,
    explorer,
    toggleExplorer,
    full,
    setFull,
    depth,
    setDepth,
    grid,
    setGrid,
    layers,
    setLayers,
    camera,
    move,
    fit,
    choose,
    pick,
  }
}
export type Workspace = ReturnType<typeof useWorkspace>
