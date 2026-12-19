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
  type Effective,
  isDisplayUnit,
  MAX_PRECISION,
  type Preferences,
  quantities,
  type Scope,
} from "@drilling/units"
import { RotateCcw } from "lucide-react"
import { Fragment } from "react"

export const labels = { project: "Project", well: "Well", geometry: "Module", pumps: "Module" }
const digits = Array.from({ length: MAX_PRECISION + 1 }, (_, n) => n)
export function Fields({
  scope,
  value,
  effective,
  change,
  disabled,
}: {
  scope: Scope
  value: Preferences
  effective: Effective
  change: (next: Preferences) => void
  disabled: boolean
}) {
  const rows = quantities(scope)
  const inherits = value.mode === "partial" || value.mode === "inherited"
  function update(key: string, field: "units" | "precision", raw: string) {
    const units = { ...value.units },
      precision = { ...value.precision }
    if (field === "units") {
      if (raw === "") delete units[key]
      else units[key] = raw
    } else if (raw === "") delete precision[key]
    else precision[key] = Number(raw)
    const empty = !Object.keys(units).length && !Object.keys(precision).length
    change({ units, precision, mode: inherits ? (empty ? "inherited" : "partial") : value.mode })
  }
  function source(source: Scope) {
    return (
      <span className={source === scope ? "font-medium text-primary" : "text-muted-foreground"}>
        {labels[source]}
        {source !== scope && " · inherited"}
      </span>
    )
  }
  return (
    <Table containerClassName="min-h-0 flex-1 overflow-auto" className="text-xs">
      <TableHeader className="sticky top-0 z-10 bg-muted">
        <TableRow>
          {["Quantity", "Unit", "Unit source", "Decimals", "Precision source"].map((label) => (
            <TableHead key={label}>{label}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ key, label, group, units }, index) => {
          const row = effective[key]
          const reset = (field: "units" | "precision") => {
            const title = `Reset ${label} ${field === "units" ? "unit" : "precision"}`
            return (
              inherits && (
                <Button
                  type="button"
                  disabled={disabled || value[field][key] === undefined}
                  title={title}
                  aria-label={title}
                  onClick={() => update(key, field, "")}
                >
                  <RotateCcw size={14} />
                </Button>
              )
            )
          }
          return (
            <Fragment key={key}>
              {rows[index - 1]?.group !== group && (
                <TableRow className="bg-muted/50">
                  <TableCell colSpan={5} className="py-1.5 font-semibold">
                    {group}
                  </TableCell>
                </TableRow>
              )}
              <TableRow>
                <TableCell className="font-medium">{label}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <select
                      aria-label={`${label} unit`}
                      className="control min-w-32"
                      disabled={disabled}
                      value={value.units[key] ?? ""}
                      onChange={(e) => update(key, "units", e.target.value)}
                    >
                      {inherits && (
                        <option value="">
                          Inherit
                          {!value.units[key] &&
                            ` · ${units.find((u) => u.id === row.unit)?.symbol}`}
                        </option>
                      )}
                      {units
                        .filter((u) => isDisplayUnit(key, u.id))
                        .map((u) => (
                          <option key={u.id} value={u.id} title={u.label}>
                            {u.symbol}
                          </option>
                        ))}
                    </select>
                    {reset("units")}
                  </div>
                </TableCell>
                <TableCell>{source(row.unit_source)}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <select
                      aria-label={`${label} decimals`}
                      className="control min-w-24"
                      disabled={disabled}
                      value={value.precision[key] ?? ""}
                      onChange={(e) => update(key, "precision", e.target.value)}
                    >
                      {inherits && (
                        <option value="">
                          Inherit{value.precision[key] === undefined && ` · ${row.precision}`}
                        </option>
                      )}
                      {digits.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    {reset("precision")}
                  </div>
                </TableCell>
                <TableCell>{source(row.precision_source)}</TableCell>
              </TableRow>
            </Fragment>
          )
        })}
      </TableBody>
    </Table>
  )
}
