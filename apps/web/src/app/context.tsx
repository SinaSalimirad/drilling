import { Button } from "@drilling/ui/components/button"
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import { useState } from "react"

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

export type WorkspaceTarget = { projectId: string; wellId?: string; inventoryPage?: number }
export function useContextSelection() {
  const [target, setTarget] = useState<WorkspaceTarget>()
  const [day, setDay] = useState(() => localDay())
  function shift(delta: number) {
    const date = new Date(`${day}T12:00`)
    date.setDate(date.getDate() + delta)
    if (date.getFullYear() > 0 && date.getFullYear() < 10000) setDay(localDay(date))
  }
  return { day, setDay, shift, target, setTarget }
}
export type Selection = ReturnType<typeof useContextSelection>

export function DateControls({ selection }: { selection: Selection }) {
  const { day, setDay, shift } = selection
  return (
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
  )
}
