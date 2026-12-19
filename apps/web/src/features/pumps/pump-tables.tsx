import type { Snapshot, Summary } from "@drilling/contracts/pumps"
import { Button } from "@drilling/ui/components/button"
import {
  TableCell as Cell,
  TableHead as Head,
  TableRow as Row,
  Table,
  TableBody,
  TableHeader,
} from "@drilling/ui/components/table"
import type { Effective } from "@drilling/units"
import {
  CircleCheck,
  CircleDashed,
  CirclePause,
  Gauge,
  History,
  ListPlus,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react"
import type { ReactNode } from "react"

import { presentation } from "./measurements"
import { type PumpWorkspace, views } from "./use-pumps"

type Props = { w: PumpWorkspace; data: Summary; preferences: Effective }
const primary = "bg-primary px-3 text-primary-foreground hover:bg-primary-hover"
const actionCell = "border-l bg-card text-right sm:sticky sm:right-0"
const nameCell = "sticky left-0 border-r bg-card text-left"

function Actions({ w, row }: { w: PumpWorkspace; row: Snapshot }) {
  return (
    <div className="flex justify-end gap-0.5">
      <Button aria-label="Edit" title="Edit" onClick={() => w.edit(row.entity, row)}>
        <Pencil size={14} />
      </Button>
      <Button aria-label="History" title="History" onClick={() => w.history(row)}>
        <History size={14} />
      </Button>
      <Button
        aria-label="Delete"
        title="Delete"
        className="hover:text-error"
        onClick={() => w.open({ entity: row.entity, row, mode: "delete" })}
      >
        <Trash2 size={14} />
      </Button>
    </div>
  )
}
function Column({ label, unit }: { label: string; unit?: string }) {
  return (
    <Head scope="col" className="text-right">
      {label}
      {unit && <span className="block text-[11px] font-normal text-muted-foreground">{unit}</span>}
    </Head>
  )
}
function Sheet({
  label,
  header,
  children,
}: {
  label: string
  header: ReactNode
  children: ReactNode
}) {
  return (
    <Table
      aria-label={label}
      containerClassName="min-h-0 overflow-auto"
      className="border-separate border-spacing-0 text-[13px] tabular-nums [&_:is(td,th)]:px-3! [&_td]:h-11! [&_th]:h-12!"
    >
      <TableHeader className="sticky top-0 z-10 bg-muted">
        <Row className="hover:bg-muted">
          {header}
          <Head scope="col" className="w-28 border-l bg-muted text-right sm:sticky sm:right-0">
            Actions
          </Head>
        </Row>
      </TableHeader>
      <TableBody className="text-right [&_tr[data-state=selected]>td]:bg-accent [&_tr[data-state=selected]>td:first-child]:shadow-[inset_3px_0_var(--primary)]">
        {children}
      </TableBody>
    </Table>
  )
}

function Daily({ w, data, preferences }: Props) {
  const { unit, display } = presentation(preferences)
  const missing = data.rows.filter((r) => !r.operation).length
  const incomplete = data.rows.filter((r) => r.operation?.is_active && !r.flow).length
  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-b px-4 py-3 text-muted-foreground">
        <span>
          Registered <b className="ml-1 text-base text-foreground">{data.rows.length}</b>
        </span>
        <span>
          Active <b className="ml-1 text-base text-foreground">{data.active_count ?? "—"}</b>{" "}
          {data.count_date && data.count_date !== w.day && `from ${data.count_date}`}
        </span>
        <span className="flex items-center gap-1">
          Total flow{" "}
          <b className="mx-1 text-base text-primary">
            {display("flow_rate", data.total_us_gal_per_min)}
          </b>{" "}
          {unit("flow_rate")}
        </span>
        {data.incomplete && data.rows.length > 0 && (
          <span className="rounded bg-warning-surface px-2 py-1 text-xs text-warning">
            Incomplete flow{missing > 0 && ` · ${missing} unrecorded`}
            {incomplete > 0 && ` · ${incomplete} missing inputs`}
          </span>
        )}
        {w.selected && (
          <Button
            className={`ml-auto ${primary}`}
            onClick={() => w.edit("pump_operation", w.selected?.operation ?? undefined)}
          >
            <Pencil size={14} />
            {w.selected.operation ? "Edit" : "Record"} operation
          </Button>
        )}
      </div>
      <Sheet
        label={views[0]}
        header={
          <>
            <Head scope="col" className="sticky left-0 border-r bg-muted">
              Pump
            </Head>
            <Head scope="col">Status</Head>
            <Column label="Stroke" unit={unit("stroke_length")} />
            <Column label="Liner" unit={unit("diameter")} />
            <Column label="Effective date" />
            <Column label="Efficiency" unit="%" />
            <Column label="SPM" unit={unit("spm")} />
            <Column label="Theoretical" unit={unit("displacement")} />
            <Column label="Actual" unit={unit("displacement")} />
            <Column label="Flow rate" unit={unit("flow_rate")} />
          </>
        }
      >
        {data.rows.map(
          ({
            pump: p,
            configuration: c,
            operation: o,
            displacement: d,
            flow,
            calculation_error,
            above_maximum_spm,
          }) => (
            <Row key={p.id} data-state={w.selected?.pump.id === p.id ? "selected" : undefined}>
              <Cell className={nameCell}>
                <Button
                  title={p.name}
                  aria-pressed={w.selected?.pump.id === p.id}
                  onClick={() => w.setPump(p.id)}
                >
                  <span className="max-w-40 truncate">{p.name}</span>
                </Button>
              </Cell>
              <Cell className="text-left">
                {!o ? (
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <CircleDashed size={14} />
                    Unrecorded
                  </span>
                ) : o.is_active ? (
                  <span className="inline-flex items-center gap-1 font-medium text-success">
                    <CircleCheck size={14} />
                    Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <CirclePause size={14} />
                    Inactive
                  </span>
                )}
              </Cell>
              <Cell>{display("stroke_length", p.stroke_length_canonical)}</Cell>
              <Cell>{display("diameter", c?.liner_size_canonical)}</Cell>
              <Cell>
                <Button
                  className={c ? "text-primary" : "text-warning"}
                  title="View configurations"
                  onClick={() => {
                    w.setPump(p.id)
                    w.setConfig(c?.id ?? "")
                    w.setView(views[2])
                  }}
                >
                  {c?.effective_date ?? "Missing · Configure"}
                </Button>
              </Cell>
              <Cell>{display("efficiency", c?.efficiency_ratio)}</Cell>
              <Cell>
                {display("spm", o?.spm)}
                {above_maximum_spm && (
                  <strong className="block text-xs text-warning">Above max</strong>
                )}
              </Cell>
              <Cell>{display("displacement", d?.theoretical_bbl_per_stroke)}</Cell>
              <Cell>{display("displacement", d?.actual_bbl_per_stroke)}</Cell>
              <Cell className="font-semibold">
                {calculation_error ? "Out of range" : display("flow_rate", flow?.us_gal_per_min)}
              </Cell>
              <Cell className={actionCell}>
                {o ? (
                  <Actions w={w} row={o} />
                ) : (
                  <Button
                    className="text-primary"
                    onClick={() => {
                      w.setPump(p.id)
                      w.edit("pump_operation")
                    }}
                  >
                    <Plus size={14} />
                    Record
                  </Button>
                )}
              </Cell>
            </Row>
          ),
        )}
      </Sheet>
    </>
  )
}

function Register({ w, data, preferences }: Props) {
  const { unit, display } = presentation(preferences)
  return (
    <>
      <div className="flex shrink-0 items-center justify-between border-b px-4 py-3">
        <span>
          Triplex · Single-acting{" "}
          <span className="ml-2 text-muted-foreground">({data.rows.length})</span>
        </span>
        {!!data.rows.length && (
          <Button className={primary} onClick={() => w.edit("mud_pump")}>
            <Plus size={15} />
            New pump
          </Button>
        )}
      </div>
      <Sheet
        label={views[1]}
        header={
          <>
            <Head className="sticky left-0 border-r bg-muted">Pump name</Head>
            <Head>Manufacturer</Head>
            <Head>Model</Head>
            <Column label="Stroke length" unit={unit("stroke_length")} />
            <Column label="Maximum SPM" unit={unit("spm")} />
            <Column label="Rated power" unit={unit("power")} />
            <Column label="Rated pressure" unit={unit("pressure")} />
            <Column label="Configuration" />
          </>
        }
      >
        {data.rows.map(({ pump: p, configuration }) => (
          <Row key={p.id} data-state={w.selected?.pump.id === p.id ? "selected" : undefined}>
            <Cell className={nameCell}>
              <Button aria-pressed={w.selected?.pump.id === p.id} onClick={() => w.setPump(p.id)}>
                {p.name}
              </Button>
            </Cell>
            <Cell className="text-left">{p.manufacturer ?? "—"}</Cell>
            <Cell className="text-left">{p.model ?? "—"}</Cell>
            <Cell>{display("stroke_length", p.stroke_length_canonical)}</Cell>
            <Cell>{display("spm", p.maximum_spm)}</Cell>
            <Cell>{display("power", p.rated_power_canonical)}</Cell>
            <Cell>{display("pressure", p.rated_pressure_canonical)}</Cell>
            <Cell>
              <Button
                className="text-primary"
                onClick={() => {
                  w.setPump(p.id)
                  w.setConfig(configuration?.id ?? "")
                  w.setView(views[2])
                }}
              >
                {configuration?.effective_date ?? "Configure"}
              </Button>
            </Cell>
            <Cell className={actionCell}>
              <Actions w={w} row={p} />
            </Cell>
          </Row>
        ))}
      </Sheet>
    </>
  )
}

function Configurations({ w, data, preferences }: Props) {
  const { unit, display } = presentation(preferences)
  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b px-4 py-3">
        <label className="flex items-center gap-2">
          Pump
          <select
            className="control max-w-[50vw]"
            disabled={!w.selected}
            value={w.selected?.pump.id ?? ""}
            onChange={(e) => {
              w.setPump(e.target.value)
              w.setConfig("")
            }}
          >
            {!w.selected && <option value="">No registered pumps</option>}
            {data.rows.map(({ pump: p }) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {data.rows.some((r) => r.pump.name === p.name && r.pump.id !== p.id) &&
                  ` · ${p.id.slice(0, 6)}`}
              </option>
            ))}
          </select>
        </label>
        {w.selected && (
          <span className="text-muted-foreground">
            {w.selected.configuration
              ? `Effective since ${w.selected.configuration.effective_date}`
              : "No configuration effective on this date"}
          </span>
        )}
        {!!w.configs.length && (
          <Button className={`ml-auto ${primary}`} onClick={() => w.edit("pump_configuration")}>
            <Plus size={15} />
            New configuration
          </Button>
        )}
      </div>
      <Sheet
        label={views[2]}
        header={
          <>
            <Head className="sticky left-0 border-r bg-muted">Effective date</Head>
            <Column label="Liner size" unit={unit("diameter")} />
            <Column label="Volumetric efficiency" unit="%" />
            <Column label="Applicability" />
            <Column label="Version" />
          </>
        }
      >
        {w.configs.map((c) => (
          <Row key={c.id} data-state={w.config?.id === c.id ? "selected" : undefined}>
            <Cell className={nameCell}>
              <Button aria-pressed={w.config?.id === c.id} onClick={() => w.setConfig(c.id)}>
                {c.effective_date}
              </Button>
            </Cell>
            <Cell>{display("diameter", c.liner_size_canonical)}</Cell>
            <Cell>{display("efficiency", c.efficiency_ratio)}</Cell>
            <Cell>
              {c.id === w.selected?.configuration?.id ? (
                <strong className="text-success">Effective</strong>
              ) : c.effective_date > w.day ? (
                "Future"
              ) : (
                "Superseded"
              )}
            </Cell>
            <Cell>v{c.version}</Cell>
            <Cell className={actionCell}>
              <Actions w={w} row={c} />
            </Cell>
          </Row>
        ))}
      </Sheet>
    </>
  )
}

export function PumpTables(props: Props) {
  const { w } = props
  const configuration = w.view === views[2]
  const empty = !w.selected || (configuration && !w.configs.length)
  const Icon = configuration ? ListPlus : Gauge
  const hint = configuration
    ? "Register a pump before adding an effective liner size and efficiency."
    : w.view === views[1]
      ? "Add the pump name and stroke length to start the register."
      : "Register a pump, then set its liner size and efficiency to calculate flow."
  return (
    <>
      {configuration ? (
        <Configurations {...props} />
      ) : w.view === views[1] ? (
        <Register {...props} />
      ) : (
        <Daily {...props} />
      )}
      {empty && (
        <div className="m-auto flex max-w-lg flex-col items-center gap-2 px-4 py-6 text-center">
          <div className="mb-1 rounded-full bg-accent p-3 text-primary">
            <Icon size={24} />
          </div>
          <h2 className="text-base font-semibold">
            {w.selected
              ? `No configurations for ${w.selected.pump.name}`
              : `No pumps registered for ${w.well?.name}`}
          </h2>
          <p className="text-muted-foreground">
            {w.selected ? "Set the effective date, liner size and volumetric efficiency." : hint}
          </p>
          <Button
            className={`mt-2 ${primary}`}
            onClick={() => w.edit(w.selected ? "pump_configuration" : "mud_pump")}
          >
            <Plus size={16} />
            {w.selected ? "New configuration" : "New pump"}
          </Button>
        </div>
      )}
    </>
  )
}
