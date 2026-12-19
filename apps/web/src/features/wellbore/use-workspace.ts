import type { GeometryRecord } from "@drilling/contracts/geometry"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { fetchSettings, settingsKey } from "../units"
import { type Bore, type Draft, empty, lineage, type Section, sample, section } from "./geometry"
import { measurements } from "./measurements"

export type Editor =
  | "New wellbore"
  | "New sidetrack"
  | "Add section"
  | "Edit section"
  | "Remove section"
  | "Section history"
  | "Reset sample"
  | "Rename wellbore"
  | "Wellbore history"
export function useWorkspace(active: boolean) {
  const [project, setProject] = useState("live")
  const [selectedWell, setWell] = useState("")
  const demo = project === "sample"
  const catalogQuery = useQuery({
    queryKey: ["inventory-wells", "wellbore-catalog"],
    enabled: active && !demo,
    queryFn: async ({ signal }) => (await import("./api")).catalog(signal),
    retry: false,
  })
  const wells = catalogQuery.data?.wells ?? []
  const firstWell = wells[0]?.id
  useEffect(() => {
    if (!demo && !selectedWell && firstWell) setWell(firstWell)
  }, [demo, selectedWell, firstWell])
  const current = wells.find((row) => row.id === selectedWell)
  const well = demo ? selectedWell : (current?.id ?? "")
  const [asOf, setAsOf] = useState<string>()
  const tree = useQuery({
    queryKey: asOf ? ["recorded-wellbores", well, asOf] : ["wellbores", well],
    enabled: active && !demo && !!well && !catalogQuery.isError,
    queryFn: async ({ signal }) => (await import("./api")).hierarchy(well, signal, asOf),
    retry: false,
  })
  const target = { scope: "geometry", owner_id: well } as const
  const preferences = useQuery({
    queryKey: settingsKey(target),
    enabled: active && !demo && !!well,
    queryFn: ({ signal }) => fetchSettings(target, signal),
    retry: false,
  })
  const units = measurements(demo ? undefined : preferences.data?.effective)
  const ready =
    demo || (!!well && tree.isSuccess && catalogQuery.isSuccess && preferences.isSuccess)

  const [drafts, setDrafts] = useState<Record<string, Draft>>({ sample })
  const draft = drafts[well] ?? empty
  const { sectionId } = draft
  const bores: Bore[] = demo
    ? draft.bores
    : (tree.data ?? []).map((row) => ({
        id: row.id,
        parent: row.parent_wellbore_id,
        name: row.name,
        kickoff: row.kickoff_md_ft,
        shared: [],
      }))
  const boreId =
    bores.find((b) => b.id === draft.boreId)?.id ?? bores.find((b) => b.parent === null)?.id ?? ""
  const saved = demo ? undefined : tree.data?.find((row) => row.id === boreId)
  const bore = bores.find((b) => b.id === boreId)
  const path = lineage(bores, bore)

  const [record, setRecord] = useState<GeometryRecord>()
  const geometry = useQuery({
    queryKey: ["geometry", well, boreId, asOf ?? null],
    enabled: active && !demo && ready && !!boreId,
    queryFn: async ({ signal }) =>
      (await import("./geometry-api")).loadGeometry(well, boreId, signal, asOf),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const live = geometry.isSuccess ? geometry.data : undefined
  const sections = demo
    ? draft.sections
    : live
      ? [...live.owned, ...live.inherited].map(section)
      : []
  const effective = demo
    ? sections.filter((s) => s.owner === boreId || bore?.shared.includes(s.id))
    : sections
  const canWrite = ready && !asOf && (demo || !!live)
  function showHistory(row: GeometryRecord) {
    setRecord(row)
    edit("Section history")
  }
  function viewAt(at?: string) {
    edit(null)
    setAsOf(at)
    fit()
  }
  const selected = effective.find((s) => s.id === sectionId)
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
  function update(change: Partial<Draft>) {
    setDrafts((prev) => ({ ...prev, [well]: { ...(prev[well] ?? empty), ...change } }))
  }
  function context(projectId: string, wellId: string) {
    edit(null)
    setAsOf(undefined)
    setProject(projectId)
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
  function saveSection(record: Section) {
    if (!demo) return
    const next = sections.some((s) => s.id === record.id)
      ? sections.map((s) => (s.id === record.id ? record : s))
      : [...sections, record]
    update({ sections: next, sectionId: record.id })
    fold(collapsed.filter((id) => id !== record.owner))
    setLayers((prev) => ({ ...prev, [record.layer]: true }))
    setFull(false)
    fit()
    edit(null)
    requestAnimationFrame(() =>
      document.getElementById(`geometry-${record.id}`)?.scrollIntoView({ block: "nearest" }),
    )
  }
  function saveBore(item: Bore) {
    if (!demo) return
    update({ bores: [...bores, item], boreId: item.id, sectionId: "" })
    close([])
    fold([])
    fit()
    edit(null)
  }
  function confirm() {
    if (!demo) return
    if (editor === "Reset sample" && well === "sample") {
      update(sample)
      setFull(false)
      setLayers({ Actual: true, Planned: true })
      fold([])
      close([])
      fit()
    } else if (editor === "Remove section" && selected?.owner === boreId) {
      update({
        sections: sections.filter((s) => s.id !== sectionId),
        sectionId: "",
        bores: draft.bores.map((b) => ({
          ...b,
          shared: b.shared.filter((id) => id !== sectionId),
        })),
      })
    }
    edit(null)
  }
  return {
    project,
    demo,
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
    effective,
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
    saveSection,
    saveBore,
    confirm,
  }
}
export type Workspace = ReturnType<typeof useWorkspace>
