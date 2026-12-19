import { Button } from "@drilling/ui/components/button"
import { Grid2x2, Maximize, Minus, Plus, Ruler } from "lucide-react"
import { useRef } from "react"
import { type Bore, lineage, type Section } from "./geometry"
import type { Workspace } from "./use-workspace"

function interactive(label: string, run: () => void) {
  return {
    role: "button",
    tabIndex: 0,
    "aria-label": label,
    className: "cursor-pointer hover:opacity-75",
    onClick: run,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault()
        run()
      }
    },
  }
}

function Topology({ w }: { w: Workspace }) {
  // Keep each subtree contiguous even if a sibling was created before a grandchild.
  function descendants(parent: string | null): Bore[] {
    return w.bores.filter((b) => b.parent === parent).flatMap((b) => [b, ...descendants(b.id)])
  }
  const ordered = descendants(null)
  const positions = ordered.map((b, i) => ({
    x: 22 + (lineage(w.bores, b).length - 1) * 34,
    y: 38 + i * 72,
  }))
  return (
    <g>
      {ordered.map((b, i) => {
        const { x, y } = positions[i]
        const parent = positions[ordered.findIndex((p) => p.id === b.parent)]
        const current = b === w.bore
        return (
          <g key={b.id} {...interactive(b.name, () => w.choose(b.id))}>
            {parent && (
              <path
                d={`M${parent.x} ${parent.y} V${y} H${x}`}
                stroke="var(--muted-foreground)"
                fill="none"
                strokeWidth="2"
              />
            )}
            <circle cx={x} cy={y} r={5} fill={current ? "var(--primary)" : "var(--foreground)"} />
            <rect
              x={x + 10}
              y={y - 22}
              width={202}
              height={48}
              rx={4}
              fill={current ? "var(--accent)" : "var(--card)"}
              stroke={current ? "var(--primary)" : "var(--border)"}
            />
            <text x={x + 20} y={y - 3} fontSize={13} fontWeight={600}>
              {b.name.length > 22 ? `${b.name.slice(0, 21)}…` : b.name}
            </text>
            <text x={x + 20} y={y + 14} fontSize={11}>
              {b.kickoff === null
                ? "Root"
                : w.depth
                  ? `Kickoff · ${w.units.md(b.kickoff)} ${w.units.depth}`
                  : "Sidetrack"}
              {current ? " · Selected" : ""}
            </text>
            <title>{b.name}</title>
          </g>
        )
      })}
    </g>
  )
}

function Profile({ w }: { w: Workspace }) {
  const records = w.effective
  const max = Math.max(...records.map((s) => s.bottom), ...w.path.map((b) => b.kickoff ?? 0))
  if (!max)
    return (
      <text x={180} y={200} textAnchor="middle" fontSize={13}>
        No measured intervals
      </text>
    )
  const y = (md: number) => 34 + (md / max) * 372
  const widths = [...new Set(records.map((s) => s.diameter))].sort((a, b) => a - b)
  const radius = (s: Section) =>
    18 +
    widths.indexOf(s.diameter) * Math.min(14, 58 / Math.max(1, widths.length - 1)) +
    (s.layer === "Planned" ? 5 : 0)
  const visible = records
    .filter((s) => w.layers[s.layer])
    .sort((a, b) => Number(a === w.selected) - Number(b === w.selected))
  const labels = visible.slice().sort((a, b) => a.bottom - b.bottom)
  let last = 12
  const spacing = Math.min(19, 380 / Math.max(1, labels.length))
  return (
    <>
      <defs>
        <pattern id="bore-hatch" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 5 5 0" stroke="var(--muted-foreground)" strokeWidth="1" />
        </pattern>
      </defs>
      <path d="M54 33H254" stroke="var(--foreground)" strokeWidth="2" />
      <path d="M54 34h200v8H54Z" fill="url(#bore-hatch)" />
      <text x={154} y={21} textAnchor="middle" fontSize={11}>
        Surface
      </text>
      <path d="M154 34V414" stroke="var(--muted-foreground)" strokeDasharray="2 5" />
      {w.depth && (
        <text x={6} y={19} fontSize={11}>
          MD · {w.units.depth}
        </text>
      )}
      {Array.from({ length: 6 }, (_, i) => i).map((i) => (
        <g key={i}>
          {w.depth && (
            <text x={47} y={38 + i * 74.4} fontSize={10} textAnchor="end">
              {w.units.md(max * (i / 5))}
            </text>
          )}
          {w.grid && i > 0 && <path d={`M52 ${34 + i * 74.4}H350`} stroke="var(--border)" />}
        </g>
      ))}
      {visible.map((s) => {
        const r = radius(s),
          top = y(s.top),
          bottom = y(s.bottom)
        const planned = s.layer === "Planned",
          inherited = s.owner !== w.bore?.id
        const color =
          w.selected === s
            ? "var(--primary)"
            : inherited
              ? "var(--muted-foreground)"
              : "var(--foreground)"
        const label = `${w.bores.find((b) => b.id === s.owner)?.name} · ${s.layer} ${s.kind} · ${w.units.dia(s.diameter)} ${w.units.diameter} · ${w.units.md(s.top)}–${w.units.md(s.bottom)} ${w.units.depth}`
        return (
          <g key={s.id} {...interactive(label, () => w.pick(s, true))} stroke={color} fill={color}>
            <title>{label}</title>
            {[-1, 1].map((side) => {
              const x = 154 + side * r
              const hole = s.kind === "Open hole" || s.kind === "Hole section"
              const line = hole
                ? Array.from(
                    { length: 21 },
                    (_, i) =>
                      `${i === 0 ? "M" : "L"}${x + side * (i % 2) * 2} ${top + ((bottom - top) * i) / 20}`,
                  ).join(" ")
                : `M${x} ${top}V${bottom}`
              return (
                <g key={side}>
                  <path d={line} strokeWidth={11} stroke="transparent" fill="none" />
                  <path
                    d={line}
                    fill="none"
                    strokeWidth={planned ? 2 : hole ? 2.5 : 4}
                    strokeDasharray={planned ? "6 4" : undefined}
                  />
                  {!planned && (s.kind === "Liner" || s.kind === "Casing") && (
                    <path d={`M${x} ${bottom}h${side * 8}l${-side * 8} -10Z`} />
                  )}
                  {w.selected === s && (
                    <circle cx={x} cy={bottom} r={4} fill="var(--card)" strokeWidth={2} />
                  )}
                </g>
              )
            })}
          </g>
        )
      })}
      {w.path.map(
        (b) =>
          b.kickoff !== null && (
            <g key={b.id} transform={`translate(62 ${y(b.kickoff)})`}>
              <path d="M0 -4L4 0 0 4 -4 0Z" fill="var(--primary)" />
              <title>
                Kickoff · {b.name} · {w.units.md(b.kickoff)} {w.units.depth}
              </title>
              {w.depth && (
                <text x={-5} y={15} fontSize={10} className="fill-primary">
                  K {w.units.md(b.kickoff)}
                </text>
              )}
            </g>
          ),
      )}
      {labels.map((s, i) => {
        const pos = Math.min(
          420 - (labels.length - 1 - i) * spacing,
          Math.max(last + spacing, y(s.bottom)),
        )
        last = pos
        const plan = s.layer === "Planned",
          active = w.selected === s
        return (
          <g
            key={s.id}
            {...interactive(`Select ${s.layer} ${s.kind}`, () => w.pick(s, true))}
            tabIndex={-1}
            className={`cursor-pointer ${active ? "fill-primary font-bold" : s.owner !== w.bore?.id ? "fill-muted-foreground" : "fill-foreground"}`}
          >
            <path
              d={`M${154 + radius(s)} ${y(s.bottom)} L247 ${pos} H255`}
              stroke={active ? "var(--primary)" : "var(--muted-foreground)"}
              fill="none"
              strokeDasharray={plan ? "3 3" : undefined}
            />
            <text x={259} y={pos + 4} fontSize={11}>
              {plan ? "P" : "A"}{" "}
              {w.depth
                ? `${w.units.md(s.bottom)} ${w.units.depth}`
                : `${w.units.dia(s.diameter)} ${w.units.diameter}`}
              {s.owner !== w.bore?.id ? " *" : ""}
            </text>
          </g>
        )
      })}
    </>
  )
}

export function Schematic({ w }: { w: Workspace }) {
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const { zoom, x, y } = w.camera
  const width = w.full
    ? Math.max(360, ...w.bores.map((b) => lineage(w.bores, b).length * 34 + 216))
    : 360
  const height = w.full ? Math.max(310, w.bores.length * 72 + 10) : 442
  function scale(factor: number) {
    const next = Math.min(6, Math.max(0.5, zoom * factor))
    w.move({ zoom: next, x: (x * next) / zoom, y: (y * next) / zoom })
  }
  return (
    <aside aria-label="Wellbore schematic" className="flex h-full min-h-0 flex-col bg-card">
      <div className="flex flex-wrap items-center gap-1 border-b px-3 py-2">
        <h2 className="mr-auto font-semibold">Schematic · 2D</h2>
        <Button aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => scale(0.8)}>
          <Minus size={15} />
        </Button>
        <Button aria-label="Zoom in" disabled={zoom >= 6} onClick={() => scale(1.25)}>
          <Plus size={15} />
        </Button>
        <Button aria-label="Fit view" title="Fit view" onClick={w.fit}>
          <Maximize size={15} />
        </Button>
        <Button
          title="Depth labels"
          aria-label="Depth labels"
          aria-pressed={w.depth}
          onClick={() => w.setDepth(!w.depth)}
        >
          <Ruler size={15} />
        </Button>
        <Button
          title="Grid"
          aria-label="Grid"
          aria-pressed={w.grid}
          onClick={() => w.setGrid(!w.grid)}
        >
          <Grid2x2 size={15} />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1 px-3 pt-2 text-xs">
        {[false, true].map((full) => (
          <Button
            key={String(full)}
            aria-pressed={w.full === full}
            onClick={() => {
              w.setFull(full)
              w.fit()
            }}
          >
            {full ? "Full well" : "Selected bore"}
          </Button>
        ))}
      </div>
      {!w.full && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
          {(["Actual", "Planned"] as const).map((layer) => (
            <label key={layer} className="flex items-center gap-1">
              <input
                type="checkbox"
                className="accent-primary"
                checked={w.layers[layer]}
                onChange={() => w.setLayers({ ...w.layers, [layer]: !w.layers[layer] })}
              />
              <span
                className={`w-4 border-t-2 border-foreground ${layer === "Planned" ? "border-dashed" : ""}`}
              />
              {layer}
            </label>
          ))}
          <span className="text-muted-foreground">* Inherited</span>
        </div>
      )}
      <svg
        aria-label={w.full ? "Conceptual topology" : "Measured depth profile"}
        viewBox={`0 0 ${width} ${height}`}
        className="min-h-0 w-full flex-1 touch-none cursor-grab select-none fill-foreground active:cursor-grabbing"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, left: x, top: y }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !e.buttons) return
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y
          if (Math.hypot(dx, dy) < 4) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const scale = e.currentTarget.getScreenCTM()?.a ?? 1
          w.move({ zoom, x: d.left + dx / scale, y: d.top + dy / scale })
        }}
        onPointerUp={() => {
          drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
        onKeyDown={(e) => {
          if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return
          e.preventDefault()
          w.move({
            zoom,
            x: x + (e.key === "ArrowLeft" ? 20 : e.key === "ArrowRight" ? -20 : 0),
            y: y + (e.key === "ArrowUp" ? 20 : e.key === "ArrowDown" ? -20 : 0),
          })
        }}
      >
        <g
          transform={`translate(${width / 2 + x} ${height / 2 + y}) scale(${zoom}) translate(${-width / 2} ${-height / 2})`}
        >
          {w.full && w.grid && (
            <>
              <defs>
                <pattern id="topology-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <circle cx={1} cy={1} r={1} fill="var(--border)" />
                </pattern>
              </defs>
              <rect width={width} height={height} fill="url(#topology-grid)" />
            </>
          )}
          {w.full ? <Topology w={w} /> : <Profile w={w} />}
        </g>
      </svg>
      <p className="border-t px-3 py-2 text-xs text-muted-foreground">
        {w.full
          ? "Conceptual topology · No survey trajectory"
          : !w.layers.Actual && !w.layers.Planned
            ? "Both layers hidden"
            : !w.effective.length
              ? "No geometry defined"
              : "MD only · No trajectory · Widths exaggerated"}
      </p>
    </aside>
  )
}
