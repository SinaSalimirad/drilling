import { Button } from "@drilling/ui/components/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@drilling/ui/components/table"
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  LockKeyhole,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react"
import { comparison, type Section } from "./geometry"
import type { Workspace } from "./use-workspace"

export function GeometryTable({ w }: { w: Workspace }) {
  const { bore, effective, selected } = w
  const own = effective.filter((s) => s.owner === bore?.id)
  const source = w.path.find((b) => b.id === selected?.owner)
  function cells(s?: Section) {
    if (!s)
      return (
        <TableCell colSpan={3} className="text-center text-muted-foreground">
          —
        </TableCell>
      )
    return [s.diameter, s.top, s.bottom].map((n, i) => (
      <TableCell key={["dia", "top", "bottom"][i]} className={i === 0 ? "border-l" : ""}>
        <button
          type="button"
          id={i === 0 ? `geometry-${s.id}` : undefined}
          tabIndex={i === 0 ? 0 : -1}
          className="w-full scroll-m-16 px-1 py-2 text-right hover:underline aria-pressed:font-semibold aria-pressed:text-primary"
          aria-label={`${s.layer} ${s.kind}, ${w.units.dia(s.diameter)} ${w.units.diameter}, ${w.units.md(s.top)} to ${w.units.md(s.bottom)} ${w.units.depth}`}
          aria-pressed={selected === s}
          onClick={(e) => {
            e.stopPropagation()
            w.pick(s)
          }}
        >
          {i === 0 ? w.units.dia(n) : w.units.md(n)}
        </button>
      </TableCell>
    ))
  }
  return (
    <section
      aria-label="Geometry comparison"
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-card"
    >
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold">
            {bore?.name ?? "Wellbore"} <span className="text-muted-foreground">/ Geometry</span>
          </h1>
          <p className="text-xs text-muted-foreground">
            Actual &amp; planned comparison {!w.demo && "· Local draft"}
          </p>
        </div>
        <Button
          className="ml-auto bg-primary px-3 text-primary-foreground hover:bg-primary/90"
          disabled={!bore}
          onClick={() => w.edit("Add section")}
        >
          <Plus size={15} />
          Add section
        </Button>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 border-b px-4 py-2 text-xs text-muted-foreground">
        {(["Actual", "Planned"] as const).map((layer) => {
          const list = effective.filter((s) => s.layer === layer)
          return (
            <span key={layer}>
              {layer} max MD{" "}
              <b className="font-semibold text-foreground">
                {list.length
                  ? `${w.units.md(Math.max(...list.map((s) => s.bottom)))} ${w.units.depth}`
                  : "—"}
              </b>
            </span>
          )
        })}
        <span>
          Own records <b className="text-foreground">{own.length}</b>
        </span>
        <span>
          Inherited <b className="text-foreground">{effective.length - own.length}</b>
        </span>
      </div>
      <Table
        containerClassName="flex-1 overflow-auto"
        className="text-xs [&_td]:p-0 [&_th]:h-7 [&_th]:px-1 [&_th]:text-center"
      >
        <TableHeader className="sticky top-0 z-10 bg-muted">
          <TableRow>
            <TableHead rowSpan={2}>Section</TableHead>
            <TableHead colSpan={3} className="border-l">
              Actual
            </TableHead>
            <TableHead colSpan={3} className="border-l text-primary">
              Planned
            </TableHead>
            <TableHead rowSpan={2} className="border-l">
              Δ MD
              <br />
              {w.units.depth}
            </TableHead>
          </TableRow>
          <TableRow>
            {["Actual", "Planned"].flatMap((layer) =>
              [`Ø ${w.units.diameter}`, `Top ${w.units.depth}`, `Bottom ${w.units.depth}`].map(
                (label) => (
                  <TableHead
                    key={layer + label}
                    className={label.startsWith("Ø") ? "border-l" : ""}
                  >
                    {label}
                  </TableHead>
                ),
              ),
            )}
          </TableRow>
        </TableHeader>
        {w.path.map((owner) => {
          const inherited = owner !== bore
          const rows = comparison(effective.filter((s) => s.owner === owner.id))
          const hidden = w.collapsed.includes(owner.id)
          return (
            <TableBody key={owner.id}>
              <TableRow className="bg-muted/50">
                <TableCell colSpan={8}>
                  <div className="flex items-center gap-2 px-2">
                    <Button
                      aria-expanded={!hidden}
                      onClick={() =>
                        w.fold(
                          hidden
                            ? w.collapsed.filter((i) => i !== owner.id)
                            : [...w.collapsed, owner.id],
                        )
                      }
                    >
                      {hidden ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                      {inherited ? "Inherited" : "Own geometry"} · {owner.name} ({rows.length})
                    </Button>
                    {inherited && (
                      <>
                        <LockKeyhole size={12} />
                        {rows.length ? "Read-only" : "No shared records defined"}
                        <Button className="ml-auto text-primary" onClick={() => w.choose(owner.id)}>
                          Source
                          <ArrowUpRight size={13} />
                        </Button>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
              {!hidden &&
                rows.map(({ actual, planned }) => {
                  const first = actual ?? planned
                  if (!first) return null
                  const active = selected && (selected === actual || selected === planned)
                  return (
                    <TableRow
                      key={first.id}
                      aria-selected={!!active}
                      className={`cursor-pointer aria-selected:bg-accent ${inherited ? "text-muted-foreground" : ""}`}
                      onClick={() => w.pick(first)}
                    >
                      <TableCell>
                        <Button
                          className="w-full justify-start rounded-none px-2 text-xs"
                          onClick={(e) => {
                            e.stopPropagation()
                            w.pick(first)
                          }}
                        >
                          {first.kind}
                        </Button>
                      </TableCell>
                      {cells(actual)}
                      {cells(planned)}
                      <TableCell className="border-l text-center">
                        {actual && planned ? (
                          w.units.md(actual.bottom - planned.bottom)
                        ) : (
                          <span className="px-1 text-[11px]">Unmatched</span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              {!hidden && !inherited && !rows.length && (
                <TableRow>
                  <TableCell colSpan={8}>
                    <p className="p-5 text-muted-foreground">
                      No sections yet. Add actual or planned geometry.{" "}
                      {!w.demo && "Sections are cleared on reload."}
                    </p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          )
        })}
      </Table>
      <div className="border-t px-4 py-3 text-xs">
        {selected && source ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto">
              <strong>
                {selected.layer} · {w.units.dia(selected.diameter)} {w.units.diameter}{" "}
                {selected.kind}
              </strong>
              <p className="mt-1 text-muted-foreground">
                {source.name} · MD {w.units.md(selected.top)} – {w.units.md(selected.bottom)}{" "}
                {w.units.depth}
              </p>
            </div>
            {w.editable ? (
              <>
                <Button className="control" onClick={() => w.edit("Edit section")}>
                  <Pencil size={14} />
                  Edit
                </Button>
                <Button className="control" onClick={() => w.edit("Remove section")}>
                  <Trash2 size={14} />
                  Remove
                </Button>
              </>
            ) : (
              <Button className="control" onClick={() => w.choose(source.id, selected)}>
                Open source <ArrowUpRight size={14} />
              </Button>
            )}
          </div>
        ) : (
          <p>Select a section to inspect its geometry.</p>
        )}
        <p className="mt-2 text-muted-foreground">
          Δ MD = actual − planned bottom MD · Only linked sample pairs show variance.
        </p>
      </div>
    </section>
  )
}
