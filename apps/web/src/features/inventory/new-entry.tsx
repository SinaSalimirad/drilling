import { useProject } from "../../lib/project-context"
import type { CarriedRow, CreateInventory } from "@drilling/contracts/inventory"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { Plus } from "lucide-react"
import { useState } from "react"
import { listProducts, productError } from "../products"
import { createEntry, inventoryError, listSections } from "./api"
import { MovementForm } from "./movement-form"

type Well = { id: string; name: string }

export function NewEntry({
  well,
  day,
  carried,
  disabled,
}: {
  well?: Well
  day: string
  carried?: CarriedRow
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        className={
          carried
            ? "h-7 gap-1 px-2 text-xs text-primary hover:bg-muted"
            : "h-7.5 gap-1 bg-primary px-3 text-primary-foreground hover:bg-primary/90"
        }
        aria-label={carried ? `Add entry for ${carried.product_name}` : undefined}
        disabled={!well || disabled}
        onClick={() => setOpen(true)}
      >
        <Plus size={15} /> {carried ? "Add" : "New entry"}
      </Button>
      {open && well && (
        <EntryDialog carried={carried} well={well} day={day} onClose={() => setOpen(false)} />
      )}
    </>
  )
}

function EntryDialog({
  well,
  day,
  carried,
  onClose,
}: {
  carried?: CarriedRow
  well: Well
  day: string
  onClose: () => void
}) {
  const { api, projectId } = useProject()
  const client = useQueryClient()
  const products = useInfiniteQuery({
    queryKey: ["project-products", projectId, "inventory-options"],
    enabled: !carried,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      listProducts(api, 
        { page: String(pageParam), page_size: "100", sort_by: "name", sort_order: "asc" },
        signal,
      ),
    getNextPageParam: nextPage,
    retry: false,
    gcTime: 0,
  })
  const sections = useInfiniteQuery({
    queryKey: ["inventory-sections", well.id],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => listSections(api, well.id, pageParam, signal),
    getNextPageParam: nextPage,
    retry: false,
    gcTime: 0,
  })
  const save = useMutation({
    mutationFn: (input: CreateInventory) => createEntry(api, well.id, input),
    retry: false,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["inventory", well.id] })
      onClose()
    },
  })
  return (
    <Dialog
      title="New inventory entry"
      onClose={() => {
        if (!save.isPending) onClose()
      }}
    >
      <p className="mb-4 text-muted-foreground">
        {well.name} · {day}
      </p>
      {products.isLoadingError || sections.isLoadingError ? (
        <div role="alert" className="grid gap-3">
          {products.isError ? productError(products.error) : inventoryError(sections.error)}
          <Button
            className="control"
            onClick={() => {
              if (products.isError) void products.refetch()
              if (sections.isError) void sections.refetch()
            }}
          >
            Retry
          </Button>
        </div>
      ) : (!carried && products.isPending) || sections.isPending ? (
        <p role="status">Loading products and sections…</p>
      ) : !carried && !products.data?.pages[0].total_items ? (
        <p>Add a product in Mud → Product before recording inventory.</p>
      ) : !sections.data.pages[0].total_items ? (
        <p>This well needs a hole section before inventory can be recorded.</p>
      ) : (
        <MovementForm
          create={{
            day,
            wellId: well.id,
            carried,
            submit: save.mutate,
            products:
              products.data?.pages.flatMap((page) =>
                page.data.map(({ id, product, origin }) => ({
                  id,
                  name: `${product.name} · ${product.size} ${product.unit} · ${origin}${product.specific_gravity === null ? "" : ` · SG ${product.specific_gravity}`}`,
                })),
              ) ?? [],
            sections: sections.data.pages.flatMap((page) => page.data),
            moreProducts: products.hasNextPage
              ? () => products.fetchNextPage({ cancelRefetch: false })
              : undefined,
            moreSections: sections.hasNextPage
              ? () => sections.fetchNextPage({ cancelRefetch: false })
              : undefined,
          }}
          pending={save.isPending}
          error={
            save.isError
              ? inventoryError(save.error)
              : products.isError || sections.isError
                ? "Could not refresh the list. Reopen this form to refresh options."
                : undefined
          }
          onCancel={onClose}
        />
      )}
    </Dialog>
  )
}

function nextPage(page: { page: number; total_pages: number }) {
  return page.page < page.total_pages ? page.page + 1 : undefined
}
