import { useState } from "react"
import { type Bore, type Draft, empty, lineage, type Section, sample } from "./geometry"

export type Editor =
  | "New wellbore"
  | "New sidetrack"
  | "Add section"
  | "Edit section"
  | "Remove section"
  | "Reset sample"
export function useWorkspace() {
  const [project, setProject] = useState("sample")
  const [well, setWell] = useState("sample")
  const [drafts, setDrafts] = useState<Record<string, Draft>>({ sample })
  const draft = drafts[well] ?? empty
  const { bores, sections, boreId, sectionId } = draft
  const bore = bores.find((b) => b.id === boreId)
  const path = lineage(bores, bore)
  const effective = sections.filter((s) => s.owner === boreId || bore?.shared.includes(s.id))
  const selected = effective.find((s) => s.id === sectionId)
  const [editor, edit] = useState<Editor | null>(null)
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
    setDrafts((prev) => ({ ...prev, [well]: { ...draft, ...change } }))
  }
  function context(projectId: string, wellId: string) {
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
    update({ bores: [...bores, item], boreId: item.id, sectionId: "" })
    close([])
    fold([])
    fit()
    edit(null)
  }
  function confirm() {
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
        bores: bores.map((b) => ({ ...b, shared: b.shared.filter((id) => id !== sectionId) })),
      })
    }
    edit(null)
  }
  return {
    project,
    well,
    context,
    bores,
    bore,
    path,
    effective,
    selected,
    editable: selected?.owner === boreId,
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
