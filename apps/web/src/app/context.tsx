import { Button } from "@drilling/ui/components/button"
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Folder,
  FolderOpen,
  GitBranch,
  type LucideIcon,
  PanelLeftClose,
  TowerControl,
} from "lucide-react"
import { useState } from "react"

const projects = [
  {
    name: "North Field",
    wells: [
      { name: "NF-104", bores: ["Main bore", "Sidetrack 1"] },
      { name: "NF-105", bores: ["Main bore"] },
      { name: "NF-106", bores: ["Main bore"] },
    ],
  },
  {
    name: "South Field",
    wells: [
      { name: "SF-201", bores: ["Main bore"] },
      { name: "SF-202", bores: ["Main bore"] },
    ],
  },
  { name: "West Ridge", wells: [{ name: "WR-301", bores: ["Main bore"] }] },
]

export function localDay(date = new Date()) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-")
}
export function displayDay(day: string) {
  return new Date(`${day}T12:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

export function useContextSelection() {
  const [project, setProject] = useState(projects[0])
  const [well, setWell] = useState(project.wells[0])
  const [bore, setBore] = useState(well.bores[0])
  const [day, setDay] = useState(() => localDay())
  const [previewDay] = useState(day)
  function select(
    nextProject: typeof project,
    nextWell = nextProject.wells[0],
    nextBore = nextWell.bores[0],
  ) {
    setProject(nextProject)
    setWell(nextWell)
    setBore(nextBore)
  }
  function shift(delta: number) {
    const date = new Date(`${day}T12:00`)
    date.setDate(date.getDate() + delta)
    if (date.getFullYear() > 0 && date.getFullYear() < 10000) setDay(localDay(date))
  }
  return {
    project,
    well,
    bore,
    day,
    setDay,
    select,
    shift,
    isPreviewProject: project === projects[0],
    hasPreview: well === projects[0].wells[0] && day === previewDay,
    reset: () => {
      select(projects[0])
      setDay(previewDay)
    },
  }
}
export type Selection = ReturnType<typeof useContextSelection>

function Selector({
  label,
  icon: Icon,
  options,
  value,
  change,
}: {
  label: string
  icon: LucideIcon
  options: string[]
  value: string
  change: (index: number) => void
}) {
  return (
    <label className="control relative">
      <Icon size={16} className="text-muted-foreground" />
      {value}
      <ChevronDown size={14} className="ml-auto" />
      <select
        aria-label={label}
        className="absolute inset-0 w-full cursor-pointer opacity-0"
        value={value}
        onChange={(event) => change(event.target.selectedIndex)}
      >
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  )
}

export function ContextBar({
  selection,
  showWellbore,
}: {
  selection: Selection
  showWellbore: boolean
}) {
  const { project, well, bore, select, day, setDay, shift } = selection
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-muted/60 px-4 py-2 font-medium">
      <Selector
        icon={Folder}
        label="Project"
        options={projects.map((p) => p.name)}
        value={project.name}
        change={(i) => select(projects[i])}
      />
      <Selector
        icon={TowerControl}
        label="Well"
        options={project.wells.map((w) => w.name)}
        value={well.name}
        change={(i) => select(project, project.wells[i])}
      />
      {showWellbore && (
        <Selector
          icon={GitBranch}
          label="Wellbore"
          options={well.bores}
          value={bore}
          change={(i) => select(project, well, well.bores[i])}
        />
      )}
      <div className="flex items-center gap-1 sm:ml-auto">
        <Button aria-label="Previous day" title="Previous day" onClick={() => shift(-1)}>
          <ChevronLeft size={17} />
        </Button>
        <label className="control relative">
          <CalendarDays size={16} />
          {displayDay(day)}
          <ChevronDown size={14} />
          <input
            type="date"
            aria-label="Operational date"
            min="0001-01-01"
            max="9999-12-31"
            value={day}
            onChange={(event) => {
              if (event.target.value && event.target.validity.valid) setDay(event.target.value)
            }}
            className="absolute inset-0 w-full cursor-pointer opacity-0 focus-visible:opacity-100 focus-visible:bg-card"
            onClick={(event) => event.currentTarget.showPicker?.()}
          />
        </label>
        <Button aria-label="Next day" title="Next day" onClick={() => shift(1)}>
          <ChevronRight size={17} />
        </Button>
        <Button className="control" onClick={() => setDay(localDay())}>
          Today
        </Button>
      </div>
    </div>
  )
}

export function Explorer({ selection, close }: { selection: Selection; close?: () => void }) {
  const { project, well, bore, select } = selection
  return (
    <>
      {close && (
        <div className="flex h-12 items-center justify-between border-b px-4 font-semibold">
          Project Explorer
          <Button aria-label="Close explorer" onClick={close}>
            <PanelLeftClose size={16} />
          </Button>
        </div>
      )}
      <div className="space-y-1 p-2">
        {projects.map((p) => (
          <details key={p.name} open={p === project}>
            <summary className="tree-row font-medium">
              <ChevronRight />
              <FolderOpen className="text-primary" />
              {p.name}
            </summary>
            <div className="ml-4 border-l pl-1">
              {p.wells.map((w) => (
                <details key={w.name} open={w === well}>
                  <summary className="tree-row">
                    <ChevronRight />
                    <TowerControl />
                    {w.name}
                  </summary>
                  <div className="ml-4 border-l pl-1">
                    {w.bores.map((b) => (
                      <Button
                        className="w-full justify-start px-3 py-2 text-xs"
                        key={b}
                        aria-pressed={well === w && bore === b}
                        onClick={() => select(p, w, b)}
                      >
                        <GitBranch size={15} />
                        {b}
                      </Button>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          </details>
        ))}
      </div>
    </>
  )
}
