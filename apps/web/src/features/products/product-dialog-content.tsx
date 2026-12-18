import type { CatalogRow, CreateProjectProduct } from "@drilling/contracts/inventory"
import { productOriginSchema, productSchema } from "@drilling/contracts/products"
import { Button } from "@drilling/ui/components/button"
import { useForm } from "@tanstack/react-form"
import { useId } from "react"

import { emptyProduct, type ProductDraft, parseProduct, validateProduct } from "./catalog"

export function ProductDialogContent({
  row,
  onClose,
  onSave,
  pending,
  error,
  project,
}: {
  row?: CatalogRow
  project: string
  pending: boolean
  error?: string
  onClose: () => void
  onSave: (input: CreateProjectProduct) => void
}) {
  const id = useId()
  const form = useForm({
    defaultValues: row
      ? {
          name: row.product.name,
          origin: row.origin,
          unit: row.product.unit,
          size: String(row.product.size),
          specific_gravity: row.product.specific_gravity?.toString() ?? "",
        }
      : emptyProduct,
    validators: {
      onSubmit: validateProduct,
      onChange: ({ value, formApi }) =>
        formApi.state.submissionAttempts ? validateProduct({ value }) : undefined,
    },
    onSubmit: ({ value }) => {
      const result = parseProduct(value)
      if (!result.success) return
      if (!pending) onSave(result.data)
    },
  })

  function control(
    name: keyof ProductDraft,
    label: string,
    placeholder: string,
    options?: readonly string[],
  ) {
    const fieldId = `${id}-${name}`
    return (
      <form.Field name={name}>
        {(field) => {
          const error = field.state.meta.errors[0]
          const props = {
            id: fieldId,
            name,
            disabled: pending || (row?.has_inventory_history && name !== "origin"),
            value: field.state.value,
            onBlur: field.handleBlur,
            "aria-invalid": !!error,
            "aria-describedby": error ? `${fieldId}-error` : undefined,
            className:
              "h-7.5 w-full rounded-[6px] border border-border bg-card px-2.5 text-[13px] shadow-xs placeholder:text-muted-foreground aria-invalid:border-destructive",
          }
          return (
            <div className="flex min-w-0 flex-col gap-1">
              <label htmlFor={fieldId} className="font-medium">
                {label}
              </label>
              {options ? (
                <select {...props} onChange={(event) => field.handleChange(event.target.value)}>
                  <option value="">{placeholder}</option>
                  {options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  {...props}
                  inputMode={name === "name" ? "text" : "decimal"}
                  placeholder={placeholder}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              )}
              {error && (
                <p role="alert" id={`${fieldId}-error`} className="text-xs text-destructive">
                  {error}
                </p>
              )}
            </div>
          )
        }}
      </form.Field>
    )
  }

  return (
    <form
      className="flex flex-col gap-3 text-[13px]"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <p className="-mt-3 text-muted-foreground">{project}</p>
      {row?.has_inventory_history && (
        <p className="text-xs text-muted-foreground">
          This product has inventory history. Only origin can be changed.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {control("name", "Name", "e.g. Barite")}
        {control("origin", "Origin", "Select an origin", productOriginSchema.options)}
        <form.Subscribe selector={(state) => state.values.unit === "equipment"}>
          {(equipment) => (
            <>
              {control(
                "size",
                equipment ? "Quantity" : "Package size",
                equipment ? "e.g. 1" : "e.g. 25",
              )}
              {control("unit", "Package unit", "Select a unit", productSchema.shape.unit.options)}
              {!equipment && control("specific_gravity", "Specific gravity", "Optional, e.g. 4.2")}
            </>
          )}
        </form.Subscribe>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 border-t pt-3">
        <Button disabled={pending} type="button" className="control" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={pending}
          type="submit"
          className="h-7.5 rounded-[6px] bg-primary px-3 text-primary-foreground hover:bg-primary/90"
        >
          {pending ? "Saving…" : row ? "Save changes" : "Create product"}
        </Button>
      </div>
    </form>
  )
}
