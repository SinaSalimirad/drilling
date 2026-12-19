import { useProject } from "../../lib/project-context"
import {
  type CarriedRow,
  type CreateInventory,
  createInventorySchema,
  type Movements,
  movementsSchema,
} from "@drilling/contracts/inventory"
import { Button } from "@drilling/ui/components/button"
import { useForm, useStore } from "@tanstack/react-form"
import { useQuery } from "@tanstack/react-query"
import { useId } from "react"
import { listInventory } from "./api"

const fields = [
  ["initial", "Initial stock"],
  ["received", "Received"],
  ["used", "Used"],
  ["returned", "Returned"],
] as const

function parseCount(text: string) {
  if (!text.trim()) return 0
  return /^\d+$/.test(text) ? Number(text) : undefined
}

type Option = { id: string; name: string }

type NewMovement = {
  wellId: string
  carried?: CarriedRow
  day: string
  submit: (entry: CreateInventory) => void
  products: Option[]
  sections: Option[]
  moreProducts?: () => void
  moreSections?: () => void
}

type FormProps = {
  opening?: number
  onCancel: () => void
  pending: boolean
  error?: string
} & (
  | { create: NewMovement; values?: never; onSave?: never }
  | { create?: never; values: Movements; onSave: (changes: Movements) => void }
)

export function MovementForm({
  opening,
  create,
  values,
  onSave,
  onCancel,
  pending,
  error,
}: FormProps) {
  const { api } = useProject()
  const id = useId()
  const form = useForm({
    defaultValues: {
      project_product_id: create?.carried?.project_product_id ?? "",
      section_id:
        create?.sections.length === 1 && !create.moreSections ? create.sections[0].id : "",
      initial: String(values?.initial ?? 0),
      received: String(values?.received ?? 0),
      used: String(values?.used ?? 0),
      returned: String(values?.returned ?? 0),
    },
    onSubmit: ({ value }) => {
      if (blocked) return
      const parsed = movementsSchema.safeParse({
        initial: carriedStock === undefined ? parseCount(value.initial) : 0,
        received: parseCount(value.received),
        used: parseCount(value.used),
        returned: parseCount(value.returned),
      })
      if (!parsed.success || pending) return
      if (!create) return onSave(parsed.data)
      const entry = createInventorySchema.safeParse({
        ...parsed.data,
        project_product_id: value.project_product_id,
        section_id: value.section_id,
        operational_date: create.day,
      })
      if (entry.success) create.submit(entry.data)
    },
  })
  const productId = useStore(form.store, (state) => state.values.project_product_id)
  const checkProduct = !!create && !create.carried && !!productId
  const existing = useQuery({
    queryKey: ["inventory", create?.wellId, create?.day, "product", productId],
    enabled: checkProduct,
    queryFn: async ({ signal }) => {
      if (!create) return null
      const sheet = await listInventory(api, create.wellId, create.day, 1, 1, signal, productId)
      return sheet.data[0] ?? null
    },
    retry: false,
    gcTime: 0,
  })
  const carriedStock = opening ?? create?.carried?.initial_stock ?? existing.data?.initial_stock
  const duplicate = checkProduct && !!existing.data?.id
  const blocked = checkProduct && (existing.isPending || existing.isError || duplicate)
  return (
    <form
      className="grid gap-4 text-[13px]"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      {create &&
        (
          [
            ["project_product_id", "Product", create.products, create.moreProducts],
            ["section_id", "Hole section", create.sections, create.moreSections],
          ] as const
        ).map(([name, label, options, more]) => (
          <form.Field key={name} name={name}>
            {(field) => (
              <div className="grid min-w-0 gap-1">
                <label htmlFor={id + name}>{label}</label>
                {name === "project_product_id" && create.carried ? (
                  <output id={id + name} className="control">
                    {create.carried.product_name} · {create.carried.package_label}
                  </output>
                ) : (
                  <select
                    id={id + name}
                    required
                    className="control min-w-0 w-full"
                    disabled={pending}
                    value={field.state.value}
                    onChange={(event) => {
                      if (name === "project_product_id") form.resetField("initial")
                      field.handleChange(event.target.value)
                    }}
                    onBlur={field.handleBlur}
                  >
                    <option value="">Select {label.toLowerCase()}…</option>
                    {options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                )}
                {more && !(name === "project_product_id" && create.carried) && (
                  <Button
                    className="justify-self-start text-xs text-primary"
                    type="button"
                    disabled={pending}
                    onClick={more}
                  >
                    Load more {label.toLowerCase()}s
                  </Button>
                )}
              </div>
            )}
          </form.Field>
        ))}
      {checkProduct && existing.isPending && <p role="status">Checking opening stock…</p>}
      {checkProduct && existing.isError && (
        <p role="alert">
          Could not load opening stock.{" "}
          <Button type="button" onClick={() => existing.refetch()}>
            Retry
          </Button>
        </p>
      )}
      {duplicate && (
        <p role="alert">Already recorded for this day. Edit the existing row instead.</p>
      )}
      <div className="grid grid-cols-2 gap-3">
        {fields.map(([name, label]) =>
          name === "initial" && carriedStock !== undefined ? (
            <div key={name} className="grid content-start gap-1">
              <label htmlFor={id + name}>Initial stock</label>
              <input
                id={id + name}
                className="control w-full bg-muted"
                readOnly
                value={carriedStock}
              />
            </div>
          ) : (
            <form.Field
              key={name}
              name={name}
              validators={{
                onChange: ({ value }) =>
                  movementsSchema.shape[name].safeParse(parseCount(value)).success
                    ? undefined
                    : "Enter a whole number from 0 to 2147483647.",
              }}
            >
              {(field) => (
                <div className="grid content-start gap-1">
                  <label htmlFor={id + name}>{label}</label>
                  <input
                    id={id + name}
                    className="control w-full"
                    inputMode="numeric"
                    disabled={pending}
                    value={field.state.value}
                    onFocus={(event) => event.target.select()}
                    onBlur={(event) => {
                      if (!event.currentTarget.value.trim()) field.handleChange("0")
                      field.handleBlur()
                    }}
                    onChange={(event) => field.handleChange(event.target.value)}
                    aria-invalid={!field.state.meta.isValid}
                  />
                  {field.state.meta.errors[0] && (
                    <span role="alert" className="text-xs text-destructive">
                      {field.state.meta.errors[0]}
                    </span>
                  )}
                </div>
              )}
            </form.Field>
          ),
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {carriedStock !== undefined && !duplicate
          ? "Initial stock is carried over from the previous balance."
          : "Initial stock is only recorded on the first day for this product at this well."}
      </p>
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
          disabled={pending || blocked}
        >
          {pending ? "Saving…" : create ? "Save entry" : "Save"}
        </Button>
      </div>
    </form>
  )
}
