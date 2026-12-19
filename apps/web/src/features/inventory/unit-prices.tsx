import { useProject } from "../../lib/project-context"
import { priceSchema } from "@drilling/contracts/products"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { useForm } from "@tanstack/react-form"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, ChevronRight, Pencil, Tags } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { listProducts, productError } from "../products"
import { cancelPriceEdit, type PriceEdit, startPriceEdit, updatePrice } from "./prices"

export function UnitPrices() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button className="control print:hidden" onClick={() => setOpen(true)}>
        <Tags size={16} /> Unit prices
      </Button>
      {open && <PriceDialog onClose={() => setOpen(false)} />}
    </>
  )
}

function PriceDialog({ onClose }: { onClose: () => void }) {
  const { api, projectId } = useProject()
  const client = useQueryClient()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const query = { page: String(page), page_size: "10", search: search.trim() }
  const catalog = useQuery({
    queryKey: ["project-products", projectId, query],
    queryFn: ({ signal }) => listProducts(api, query, signal),
    retry: false,
    gcTime: 0,
  })
  const { data } = catalog
  const [edit, setEdit] = useState<PriceEdit | null>(null)
  const mounted = useRef(false)
  const active = useRef<PriceEdit | null>(null)
  const release = useMutation({ mutationFn: (value: PriceEdit) => cancelPriceEdit(api, value) })
  const { mutate: releaseLock } = release
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (active.current) releaseLock(active.current)
    }
  }, [releaseLock])
  const acquire = useMutation({
    mutationFn: (value: PriceEdit["row"]) => startPriceEdit(api, value),
    onSuccess: (lease) => {
      if (!mounted.current) return releaseLock(lease)
      active.current = lease
      setEdit(lease)
    },
  })
  const save = useMutation({
    mutationFn: ({ lease, price }: { lease: PriceEdit; price: string | null }) =>
      updatePrice(api, lease, price),
    retry: false,
    onSuccess: () => {
      active.current = null
      setEdit(null)
      return Promise.all([
        client.invalidateQueries({ queryKey: ["project-products"] }),
        client.invalidateQueries({ queryKey: ["inventory"] }),
      ])
    },
  })
  function cancel() {
    if (!edit || save.isPending) return
    active.current = null
    releaseLock(edit)
    setEdit(null)
    save.reset()
    void catalog.refetch()
  }
  const busy = acquire.isPending || release.isPending || save.isPending
  return (
    <Dialog
      title={edit ? "Edit unit price" : "Unit prices"}
      onClose={() => {
        if (!save.isPending) onClose()
      }}
    >
      <div className="grid gap-3 text-[13px]">
        {data && (
          <p className="text-muted-foreground">Project prices · {data.project.name} · All wells</p>
        )}
        {edit ? (
          <PriceForm
            edit={edit}
            onSave={(price) => save.mutate({ lease: edit, price })}
            onCancel={cancel}
            pending={save.isPending}
            error={save.isError ? productError(save.error) : undefined}
          />
        ) : (
          <>
            <input
              type="search"
              aria-label="Search products"
              placeholder="Search products..."
              maxLength={128}
              className="control w-full"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
            />
            {catalog.isPending && <p role="status">Loading products…</p>}
            {catalog.isError && (
              <p role="alert">
                {productError(catalog.error)}{" "}
                <Button onClick={() => catalog.refetch()}>Retry</Button>
              </p>
            )}
            {(acquire.isError || release.isError) && (
              <p role="alert" className="text-destructive">
                {productError(acquire.error ?? release.error)}
              </p>
            )}
            {data && (
              <>
                <ul className="max-h-[42dvh] divide-y overflow-auto rounded-md border">
                  {data.data.map((row) => (
                    <li key={row.id} className="flex items-center gap-2 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium wrap-anywhere">{row.product.name}</p>
                        <span className="text-xs text-muted-foreground">
                          {row.product.size} {row.product.unit} · {row.origin}
                          {row.product.specific_gravity !== null &&
                            ` · SG ${row.product.specific_gravity}`}
                        </span>
                      </div>
                      <span className="max-w-36 wrap-anywhere tabular-nums">
                        {row.unit_price ?? "Not set"}
                      </span>
                      <Button
                        className="control"
                        disabled={busy || catalog.isError}
                        aria-label={`Edit unit price for ${row.product.name}`}
                        onClick={() => {
                          release.reset()
                          acquire.mutate(row)
                        }}
                      >
                        <Pencil size={14} />
                        {row.unit_price === null ? "Set" : "Edit"}
                      </Button>
                    </li>
                  ))}
                  {!data.data.length && (
                    <li className="p-5 text-center">
                      {search.trim() ? "No matching products" : "No products on this page."}
                    </li>
                  )}
                </ul>
                <div className="flex items-center justify-end gap-2">
                  <span className="mr-auto">
                    {data.total_items} {data.total_items === 1 ? "product" : "products"}
                  </span>
                  <Button
                    className="control"
                    aria-label="Previous page"
                    disabled={page === 1 || busy}
                    onClick={() => setPage(page - 1)}
                  >
                    <ChevronLeft size={14} />
                  </Button>
                  Page {page}
                  <Button
                    className="control"
                    aria-label="Next page"
                    disabled={page >= data.total_pages || busy}
                    onClick={() => setPage(page + 1)}
                  >
                    <ChevronRight size={14} />
                  </Button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}

function PriceForm({
  edit,
  onSave,
  onCancel,
  pending,
  error,
}: {
  edit: PriceEdit
  onSave: (price: string | null) => void
  onCancel: () => void
  pending: boolean
  error?: string
}) {
  const form = useForm({
    defaultValues: { unit_price: edit.row.unit_price ?? "" },
    onSubmit: ({ value }) => {
      if (!pending && !error) onSave(value.unit_price.trim() || null)
    },
  })
  const product = edit.row.product
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <p className="font-medium wrap-anywhere">
        {product.name} · {product.size} {product.unit}
      </p>
      <form.Field
        name="unit_price"
        validators={{
          onChange: ({ value }) =>
            value.trim() && !priceSchema.safeParse(value.trim()).success
              ? "Enter a non-negative price, e.g. 18.50."
              : undefined,
        }}
      >
        {(field) => (
          <div className="grid gap-1">
            <label htmlFor="inventory-unit-price">
              {product.unit === "equipment" ? "Fixed project amount" : "Unit price per package"}
            </label>
            <input
              id="inventory-unit-price"
              className="control w-full"
              inputMode="decimal"
              disabled={pending}
              value={field.state.value}
              onChange={(event) => field.handleChange(event.target.value)}
              onBlur={field.handleBlur}
              aria-invalid={!field.state.meta.isValid}
              aria-describedby="price-help"
            />
            <p id="price-help" className="text-xs text-muted-foreground">
              Leave blank to clear the price. Zero is a valid price.
            </p>
            {field.state.meta.errors[0] && (
              <p role="alert" className="text-destructive">
                {field.state.meta.errors[0]}
              </p>
            )}
          </div>
        )}
      </form.Field>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" className="control" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          className="h-7.5 bg-primary px-3 text-primary-foreground hover:bg-primary/90"
          disabled={pending || !!error}
        >
          {pending ? "Saving…" : "Save price"}
        </Button>
      </div>
    </form>
  )
}
