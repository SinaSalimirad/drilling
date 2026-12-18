import {
  type CatalogRow,
  type CreateProjectProduct,
  MAX_PRODUCT_DELETIONS,
  type ProductQuery,
  type ProjectProduct,
} from "@drilling/contracts/inventory"
import { productSchema } from "@drilling/contracts/products"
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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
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
import { useEffect, useRef, useState } from "react"
import {
  acquireProductLock,
  createProduct,
  deleteProducts,
  listProducts,
  type ProductEdit,
  productError,
  releaseProductLock,
  updateProduct,
} from "./api"
import { ProductDialogContent } from "./product-dialog-content"

type Selection = { id: string; expected_version: number; label: string }
type Action =
  { type: "create" } | { type: "edit"; edit: ProductEdit } | { type: "delete"; items: Selection[] }

function selectionOf(row: ProjectProduct): Selection {
  const { name, unit, size, specific_gravity } = row.product
  return {
    id: row.id,
    expected_version: row.version,
    label: `${name} · ${size} ${unit}${specific_gravity === null ? "" : ` · SG ${specific_gravity}`}`,
  }
}

const dateFormat = new Intl.DateTimeFormat("sv-SE")
const defaultOrder = "Newest"
const sortOptions = [defaultOrder, "Oldest", "Name A–Z", "Name Z–A"]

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

export function ProductsScreen() {
  const client = useQueryClient()
  const [action, setAction] = useState<Action | null>(null)
  const [query, setQuery] = useState("")
  const [unit, setUnit] = useState("")
  const [order, setOrder] = useState(defaultOrder)
  const [selected, setSelected] = useState(new Map<string, Selection>())
  const [pageSize, setPageSize] = useState(10)
  const [page, setPage] = useState(1)
  const filters: ProductQuery = {
    page: String(page),
    page_size: String(pageSize),
    ...(query.trim() && { search: query.trim() }),
    ...(unit && { unit: productSchema.shape.unit.parse(unit) }),
    sort_by: order === "Newest" || order === "Oldest" ? "created_at" : "name",
    sort_order: order === "Newest" || order === "Name Z–A" ? "desc" : "asc",
  }
  const catalog = useQuery({
    queryKey: ["project-products", filters],
    queryFn: ({ signal }) => listProducts(filters, signal),
    retry: false,
    gcTime: 0,
  })
  const data = catalog.isError ? undefined : catalog.data
  const total = data?.total_items ?? 0
  const last = Math.max(1, data?.total_pages ?? 1)
  const current = data ? Math.min(page, last) : page
  const visible = data?.data ?? []
  const remainingRows = pageSize - visible.length
  const hasFilters = !!(query.trim() || unit)
  const emptyPreview = import.meta.env.DEV && catalog.isError
  useEffect(() => {
    if (page !== current) setPage(current)
  }, [page, current])
  const selectedCount = visible.filter((row) => selected.has(row.id)).length
  function selectRows(rows: ProjectProduct[], checked: boolean) {
    setSelected((previous) => {
      const next = new Map(previous)
      for (const row of rows) {
        if (checked) next.set(row.id, selectionOf(row))
        else next.delete(row.id)
      }
      return next
    })
  }
  function clearFilters() {
    setQuery("")
    setUnit("")
    setOrder(defaultOrder)
  }

  const refresh = () => client.invalidateQueries({ queryKey: ["project-products"] })
  const save = useMutation({
    mutationFn: createProduct,
    retry: false,
    onSuccess: () => {
      clearFilters()
      setPage(1)
      setAction(null)
      return refresh()
    },
  })
  const remove = useMutation({
    mutationFn: (items: Selection[]) =>
      deleteProducts({
        items: items.map(({ id, expected_version }) => ({ id, expected_version })),
      }),
    retry: false,
    onSuccess: (_, items) => {
      setSelected((previous) => {
        const next = new Map(previous)
        for (const item of items) next.delete(item.id)
        return next
      })
      setAction(null)
    },
    onSettled: refresh,
  })
  const active = useRef<ProductEdit | null>(null)
  const mounted = useRef(false)
  const release = useMutation({
    mutationFn: ({ row, lock_id }: ProductEdit) => releaseProductLock(row.id, lock_id),
    retry: false,
  })
  const { mutate: releaseLock } = release
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (active.current) releaseLock(active.current)
    }
  }, [releaseLock])
  const acquire = useMutation({
    mutationFn: async (row: CatalogRow) => ({ row, lock_id: await acquireProductLock(row.id) }),
    retry: false,
    onSuccess: (edit) => {
      if (!mounted.current) return releaseLock(edit)
      active.current = edit
      setAction({ type: "edit", edit })
    },
  })
  const update = useMutation({
    mutationFn: ({ edit, input }: { edit: ProductEdit; input: CreateProjectProduct }) =>
      updateProduct(edit, input),
    retry: false,
    onSuccess: (row) => {
      active.current = null
      selectRows([row], false)
      setAction(null)
      return Promise.all([refresh(), client.invalidateQueries({ queryKey: ["inventory"] })])
    },
  })
  const busy =
    save.isPending || remove.isPending || update.isPending || acquire.isPending || release.isPending
  function confirmDelete(items: Selection[]) {
    remove.reset()
    setAction({ type: "delete", items })
  }
  function close() {
    if (busy) return
    if (active.current) {
      releaseLock(active.current)
      active.current = null
      if (update.isError) void refresh()
    }
    setAction(null)
  }
  return (
    <>
      <section className="panel min-w-0 overflow-hidden">
        <header className="panel-heading @max-md:h-auto! @max-md:flex-wrap @max-md:py-2">
          <Package size={18} className="shrink-0 text-primary" />
          <h1 id="product-catalog" className="shrink-0">
            Product catalog
          </h1>
          {data && (
            <span className="truncate text-xs font-normal text-muted-foreground">
              {data.project.name}
            </span>
          )}
          <Button
            disabled={!data || !selected.size || busy || selected.size > MAX_PRODUCT_DELETIONS}
            className="ml-auto h-7.5 rounded-[6px] border border-destructive/30 px-3 text-[13px] text-destructive hover:bg-error-surface"
            onClick={() => confirmDelete([...selected.values()])}
          >
            <Trash2 size={15} /> Delete{selected.size ? ` (${selected.size})` : ""}
          </Button>
          <Button
            className="h-7.5 rounded-[6px] bg-primary px-3 text-[13px] text-primary-foreground hover:bg-primary/90"
            disabled={!data || busy}
            onClick={() => {
              save.reset()
              setAction({ type: "create" })
            }}
          >
            <Plus size={15} /> New product
          </Button>
        </header>
        {(acquire.isError || release.isError) && (
          <p role="alert" className="border-b px-4 py-2 text-destructive">
            {productError(acquire.error ?? release.error)}
          </p>
        )}
        {catalog.isError && (
          <div
            role="alert"
            className="flex items-center gap-2 border-b bg-warning-surface px-4 py-2"
          >
            {productError(catalog.error)}{" "}
            {emptyPreview && "Empty preview only. Saving is disabled."}
            <Button className="control ml-auto" onClick={() => catalog.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {selected.size > MAX_PRODUCT_DELETIONS && (
          <p role="alert" className="px-4 py-2 text-destructive">
            Select up to {MAX_PRODUCT_DELETIONS} products per deletion.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2 print:hidden">
          <InputGroup className="h-7.5 w-60 max-w-full rounded-[6px] border-border">
            <InputGroupAddon>
              <Search size={16} />
            </InputGroupAddon>
            <InputGroupInput
              className="h-full text-[13px] md:text-[13px]"
              aria-label="Search products"
              maxLength={128}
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
            options={["All units", ...productSchema.shape.unit.options]}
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
            {data && `${total} ${total === 1 ? "result" : "results"}`}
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
                    aria-label={`Select ${row.product.name}`}
                    checked={selected.has(row.id)}
                    onCheckedChange={(checked) => selectRows([row], checked)}
                  />
                </TableCell>
                <TableHead scope="row" className="min-w-44 max-w-0">
                  <div className="flex items-center gap-2">
                    <Package className="size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate" title={row.product.name}>
                      {row.product.name}
                    </span>
                  </div>
                </TableHead>
                <TableCell className="text-center">{row.product.size}</TableCell>
                <TableCell className="text-center">
                  <span className="inline-block rounded border bg-muted/50 px-1.5 py-0.5 text-xs font-medium">
                    {row.product.unit}
                  </span>
                </TableCell>
                <TableCell className="text-center">{row.product.specific_gravity ?? "—"}</TableCell>
                <TableCell className="text-center capitalize">{row.origin}</TableCell>
                <TableCell className="text-center text-muted-foreground">
                  {row.created_at === undefined ? "—" : dateFormat.format(new Date(row.created_at))}
                </TableCell>
                <TableCell className="text-center text-muted-foreground">
                  {row.updated_at === undefined ? "—" : dateFormat.format(new Date(row.updated_at))}
                </TableCell>
                <TableCell className="text-right">
                  <DropdownMenu
                    label={`Actions for ${row.product.name}`}
                    trigger={<Ellipsis size={16} />}
                    className="inline-flex size-7 items-center justify-center rounded-md hover:bg-muted"
                  >
                    <MenuItem
                      disabled={busy}
                      onClick={() => {
                        update.reset()
                        release.reset()
                        acquire.mutate(row)
                      }}
                    >
                      <Pencil size={15} /> Edit product
                    </MenuItem>
                    <MenuItem disabled={busy} onClick={() => confirmDelete([selectionOf(row)])}>
                      <Trash2 className="text-destructive" size={15} /> Delete product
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
                      {catalog.isPending ? (
                        <p role="status">Loading products…</p>
                      ) : catalog.isError && !emptyPreview ? (
                        <p>Product catalog unavailable</p>
                      ) : (
                        <>
                          <Package className="mx-auto mb-3 text-muted-foreground" />
                          <p className="font-semibold text-sm">
                            {data && hasFilters ? "No matching products" : "No products yet"}
                          </p>
                          {data && hasFilters ? (
                            <Button className="mt-2 text-primary" onClick={clearFilters}>
                              Clear filters
                            </Button>
                          ) : (
                            <p className="mt-1 text-muted-foreground">
                              {emptyPreview
                                ? "Connect to a project to add your first product."
                                : "Use New product to add your first product."}
                            </p>
                          )}
                        </>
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
            {data && `${total} ${total === 1 ? "product" : "products"}`}
            {selected.size > 0 && (
              <Button onClick={() => setSelected(new Map())} className="text-primary">
                Clear selection ({selected.size})
              </Button>
            )}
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
          <span>{data ? `Page ${current} of ${last}` : "—"}</span>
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
                disabled={!data || target < 1 || target > last || target === current}
                onClick={() => setPage(target)}
              >
                <PageIcon size={16} />
              </Button>
            ))}
          </div>
        </footer>
      </section>
      {action?.type === "edit" && (
        <Dialog title="Edit product" onClose={close}>
          <ProductDialogContent
            row={action.edit.row}
            project={data?.project.name ?? ""}
            pending={update.isPending}
            error={update.isError ? productError(update.error) : undefined}
            onSave={(input) => update.mutate({ edit: action.edit, input })}
            onClose={close}
          />
        </Dialog>
      )}
      {action?.type === "create" && (
        <Dialog title="New product" onClose={close}>
          <ProductDialogContent
            project={data?.project.name ?? ""}
            pending={save.isPending}
            error={save.isError ? productError(save.error) : undefined}
            onSave={(input) => save.mutate(input)}
            onClose={close}
          />
        </Dialog>
      )}
      {action?.type === "delete" && (
        <Dialog
          title={
            action.items.length === 1 ? "Delete product" : `Delete ${action.items.length} products`
          }
          onClose={close}
        >
          <p>
            Remove the following {action.items.length === 1 ? "product" : "products"} from{" "}
            {data?.project.name ?? "this project"}?
          </p>
          <ul className="my-3 max-h-48 divide-y overflow-auto rounded-md border bg-background px-3 text-[13px]">
            {action.items.map((item) => (
              <li className="py-2 wrap-anywhere" key={item.id}>
                {item.label}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Products with inventory history cannot be deleted. If any product cannot be removed, the
            entire selection is kept.
          </p>
          {remove.isError && (
            <p role="alert" className="mt-3 text-destructive">
              {productError(remove.error)}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2 text-[13px]">
            <Button className="control" disabled={busy} onClick={close}>
              Cancel
            </Button>
            <Button
              className="h-7.5 bg-destructive px-3 text-destructive-foreground hover:bg-destructive/90"
              disabled={busy || remove.isError || !data}
              onClick={() => remove.mutate(action.items)}
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}
