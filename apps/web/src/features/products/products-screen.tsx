import { Button } from "@drilling/ui/components/button"
import { Checkbox } from "@drilling/ui/components/checkbox"
import { Dialog } from "@drilling/ui/components/dialog"
import { DropdownMenu, MenuItem } from "@drilling/ui/components/dropdown-menu"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@drilling/ui/components/input-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@drilling/ui/components/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@drilling/ui/components/table"
import {
  ArrowDownUp,
  Blocks,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Ellipsis,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react"
import { useState } from "react"
import { exampleProducts, type ProductDraft, type ProductRow } from "./catalog"
import { ProductDialogContent } from "./product-dialog-content"

type Action = { type: "create" } | { type: "edit" | "remove"; row: ProductRow }

const dateFormat = new Intl.DateTimeFormat("sv-SE")
const defaultOrder = "Newest"
const sortOptions = [defaultOrder, "Oldest", "Name A–Z", "Name Z–A"]

function compareProducts(a: ProductRow, b: ProductRow, order: string) {
  if (order === "Name A–Z") return a.name.localeCompare(b.name, "en")
  if (order === "Name Z–A") return b.name.localeCompare(a.name, "en")
  if (a.created_at === undefined) return b.created_at === undefined ? 0 : 1
  if (b.created_at === undefined) return -1
  return order === defaultOrder ? b.created_at - a.created_at : a.created_at - b.created_at
}

function ProductSelect({
  label,
  options,
  value,
  onChange,
  icon,
}: {
  label: string
  options: string[]
  value: string
  onChange: (value: string) => void
  icon?: React.ReactNode
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next)
      }}
    >
      <SelectTrigger
        aria-label={label}
        className={`control text-[13px] data-[size=default]:h-7.5 ${icon ? "w-36" : "w-17"}`}
      >
        {icon}
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function ProductsScreen({
  project,
  preview,
  rows,
  onChange,
}: {
  project: string
  preview: boolean
  rows?: ProductRow[]
  onChange: (rows: ProductRow[]) => void
}) {
  const products = rows ?? (preview ? exampleProducts : [])
  const [action, setAction] = useState<Action | null>(null)
  const [query, setQuery] = useState("")
  const [unit, setUnit] = useState("")
  const [order, setOrder] = useState(defaultOrder)
  const [selected, setSelected] = useState(new Set<string>())
  const [pageSize, setPageSize] = useState(10)
  const [page, setPage] = useState(1)
  const units = [...new Set(products.map((row) => row.unit).filter(Boolean))].sort()
  const search = query.trim().toLowerCase()
  const filtered = products.filter(
    (row) => (!unit || row.unit === unit) && row.name.toLowerCase().includes(search),
  )
  const sorted = filtered.sort((a, b) => compareProducts(a, b, order))
  const last = Math.max(1, Math.ceil(sorted.length / pageSize))
  const current = Math.min(page, last)
  const start = (current - 1) * pageSize
  const visible = sorted.slice(start, start + pageSize)
  const remainingRows = pageSize - visible.length
  const selectedCount = visible.filter((row) => selected.has(row.id)).length
  function selectRows(rows: ProductRow[], checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous)
      for (const row of rows) {
        if (checked) next.add(row.id)
        else next.delete(row.id)
      }
      return next
    })
  }
  const close = () => setAction(null)
  function clearSearchAndUnit() {
    setQuery("")
    setUnit("")
  }
  function clearFilters() {
    clearSearchAndUnit()
    setOrder(defaultOrder)
  }
  function save(draft: ProductDraft) {
    const previous = action?.type === "edit" ? action.row : undefined
    const now = Date.now()
    const row = {
      ...draft,
      id: previous?.id ?? crypto.randomUUID(),
      created_at: previous ? previous.created_at : now,
      updated_at: now,
    }
    const next = previous
      ? products.map((item) => (item.id === row.id ? row : item))
      : [row, ...products]
    onChange(next)
    clearSearchAndUnit()
    const position = [...next].sort((a, b) => compareProducts(a, b, order)).indexOf(row)
    setPage(Math.floor(position / pageSize) + 1)
    close()
  }
  function remove(row: ProductRow) {
    const next = products.filter((item) => item.id !== row.id)
    onChange(next)
    selectRows([row], false)
    if (unit && !next.some((item) => item.unit === unit)) {
      clearSearchAndUnit()
      setPage(1)
    } else if (current > 1 && visible.length === 1) setPage(current - 1)
    close()
  }
  return (
    <>
      <section className="panel min-w-0 overflow-hidden">
        <header className="panel-heading">
          <Package size={18} className="shrink-0 text-primary" />
          <h1 id="product-catalog">Product catalog</h1>
          <Button
            className="ml-auto h-7.5 rounded-[6px] bg-primary px-3 text-[13px] text-primary-foreground hover:bg-primary/90"
            onClick={() => setAction({ type: "create" })}
          >
            <Plus size={15} /> New product
          </Button>
        </header>
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2 print:hidden">
          <InputGroup className="h-7.5 w-60 max-w-full rounded-[6px] border-border">
            <InputGroupAddon>
              <Search size={16} />
            </InputGroupAddon>
            <InputGroupInput
              className="h-full text-[13px] md:text-[13px]"
              aria-label="Search products"
              placeholder="Search products..."
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
            />
          </InputGroup>
          <ProductSelect
            label="Filter by unit"
            icon={<Blocks className="text-muted-foreground" />}
            options={["All units", ...units]}
            value={unit || "All units"}
            onChange={(value) => {
              setUnit(value === "All units" ? "" : value)
              setPage(1)
            }}
          />
          <ProductSelect
            label="Sort products"
            icon={<ArrowDownUp className="text-muted-foreground" />}
            options={sortOptions}
            value={order}
            onChange={(value) => {
              setOrder(value)
              setPage(1)
            }}
          />
          {(query || unit || order !== defaultOrder) && (
            <Button className="h-7.5" onClick={clearFilters}>
              <X size={15} /> Clear
            </Button>
          )}
          <span aria-live="polite" className="ml-auto text-xs text-muted-foreground">
            {sorted.length} {sorted.length === 1 ? "result" : "results"}
          </span>
        </div>
        <Table aria-labelledby="product-catalog" className="text-[13px] tabular-nums">
          <TableHeader>
            <TableRow className="border-border/50">
              <TableHead scope="col" className="w-11">
                <Checkbox
                  className="border-border"
                  aria-label="Select all products on this page"
                  disabled={!visible.length}
                  checked={selectedCount > 0 && selectedCount === visible.length}
                  indeterminate={selectedCount > 0 && selectedCount < visible.length}
                  onCheckedChange={(checked) => selectRows(visible, checked)}
                />
              </TableHead>
              <TableHead scope="col" className="w-1/4">
                Product
              </TableHead>
              {[
                "Size / Quantity",
                "Unit",
                "Specific Gravity",
                "Origin",
                "Created",
                "Last modified",
              ].map((label) => (
                <TableHead scope="col" key={label} className="text-center">
                  {label}
                </TableHead>
              ))}
              <TableHead scope="col" className="text-right">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((row) => (
              <TableRow key={row.id} className="has-aria-checked:bg-accent">
                <TableCell>
                  <Checkbox
                    className="border-border"
                    aria-label={`Select ${row.name}`}
                    checked={selected.has(row.id)}
                    onCheckedChange={(checked) => selectRows([row], checked)}
                  />
                </TableCell>
                <TableHead scope="row" className="min-w-44 max-w-0">
                  <div className="flex items-center gap-2">
                    <Package className="size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate" title={row.name}>
                      {row.name}
                    </span>
                  </div>
                </TableHead>
                <TableCell className="text-center">{row.size || "—"}</TableCell>
                <TableCell className="text-center">
                  {row.unit ? (
                    <span className="inline-block rounded border bg-muted/50 px-1.5 py-0.5 text-xs font-medium">
                      {row.unit}
                    </span>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-center">{row.specific_gravity || "—"}</TableCell>
                <TableCell className="text-center capitalize">{row.origin || "—"}</TableCell>
                <TableCell className="text-center text-muted-foreground">
                  {row.created_at === undefined ? "—" : dateFormat.format(row.created_at)}
                </TableCell>
                <TableCell className="text-center text-muted-foreground">
                  {row.updated_at === undefined ? "—" : dateFormat.format(row.updated_at)}
                </TableCell>
                <TableCell className="text-right">
                  <DropdownMenu
                    label={`Actions for ${row.name}`}
                    trigger={<Ellipsis size={16} />}
                    className="inline-flex size-7 items-center justify-center rounded-md hover:bg-muted"
                  >
                    <MenuItem onClick={() => setAction({ type: "edit", row })}>
                      <Pencil size={15} />
                      Edit product
                    </MenuItem>
                    <MenuItem onClick={() => setAction({ type: "remove", row })}>
                      <Trash2 size={15} className="text-destructive" />
                      Delete product
                    </MenuItem>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
            {remainingRows > 0 && (
              <TableRow
                aria-hidden={visible.length > 0}
                className="pointer-events-none hover:bg-transparent print:hidden"
                style={{ height: `calc(${remainingRows} * var(--table-row-height))` }}
              >
                <TableCell colSpan={9} className="text-center">
                  {!visible.length && (
                    <div className="pointer-events-auto py-8">
                      <Package className="mx-auto mb-3 text-muted-foreground" />
                      <p className="font-medium">
                        {products.length ? "No matching products" : "No products yet"}
                      </p>
                      {!!products.length && (
                        <Button className="mt-2 text-primary" onClick={clearFilters}>
                          Clear filters
                        </Button>
                      )}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <footer className="flex flex-wrap items-center gap-3 px-4 py-2 text-xs">
          <span className="mr-auto text-muted-foreground">
            {sorted.length} {sorted.length === 1 ? "product" : "products"}
            {selected.size > 0 && ` · ${selected.size} selected`}
          </span>
          <div className="flex items-center gap-2">
            Rows per page
            <ProductSelect
              label="Rows per page"
              options={["10", "20", "30", "50"]}
              value={String(pageSize)}
              onChange={(value) => {
                setPageSize(Number(value))
                setPage(1)
              }}
            />
          </div>
          <span>
            Page {current} of {last}
          </span>
          <div className="flex gap-1">
            {[
              { label: "First page", icon: ChevronsLeft, target: 1 },
              { label: "Previous page", icon: ChevronLeft, target: current - 1 },
              { label: "Next page", icon: ChevronRight, target: current + 1 },
              { label: "Last page", icon: ChevronsRight, target: last },
            ].map(({ label, icon: PageIcon, target }) => (
              <Button
                key={label}
                className="size-7.5 rounded-[6px] border"
                aria-label={label}
                disabled={target < 1 || target > last || target === current}
                onClick={() => setPage(target)}
              >
                <PageIcon size={16} />
              </Button>
            ))}
          </div>
        </footer>
      </section>
      {action &&
        (action.type === "remove" ? (
          <Dialog title="Delete product" onClose={close}>
            <p className="wrap-anywhere">
              Remove <strong>{action.row.name}</strong> from the {project} preview?
            </p>
            <div className="mt-4 flex justify-end gap-2 text-[13px]">
              <Button className="control" onClick={close}>
                Cancel
              </Button>
              <Button
                className="h-7.5 bg-destructive px-3 text-destructive-foreground hover:bg-destructive/90"
                onClick={() => remove(action.row)}
              >
                Delete product
              </Button>
            </div>
          </Dialog>
        ) : (
          <Dialog title={action.type === "edit" ? "Edit product" : "New product"} onClose={close}>
            <ProductDialogContent
              product={action.type === "edit" ? action.row : undefined}
              onSave={save}
              onClose={close}
            />
          </Dialog>
        ))}
    </>
  )
}
