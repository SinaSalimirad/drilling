import { createProjectProductSchema } from "@drilling/contracts/inventory"
import { previewRows } from "../inventory"

export const emptyProduct = {
  name: "",
  origin: "",
  size: "",
  unit: "",
  specific_gravity: "",
  unit_price: "",
}

export type ProductDraft = typeof emptyProduct

function decimal(text: string) {
  return /^(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)$/.test(text.trim()) ? Number(text) : undefined
}

export function parseProduct(value: ProductDraft) {
  const equipment = value.unit === "equipment"
  return createProjectProductSchema.safeParse({
    product: {
      name: value.name,
      unit: value.unit,
      size: decimal(value.size),
      specific_gravity:
        equipment || !value.specific_gravity ? null : decimal(value.specific_gravity),
    },
    origin: value.origin,
    unit_price: value.unit_price.trim() || null,
  })
}

export function validateProduct({ value }: { value: ProductDraft }) {
  const result = parseProduct(value)
  if (result.success) return

  const messages = {
    name: "Enter a name of up to 128 characters.",
    origin: "Select an origin.",
    size:
      value.unit === "equipment"
        ? "Enter a whole number from 1 to 9999."
        : "Enter 0.01–9999.99 with up to two decimals.",
    unit: "Select a unit.",
    specific_gravity: "Enter 0.01–9999.99 with up to two decimals.",
    unit_price: "Enter a non-negative price, e.g. 18.50.",
  }
  const fields: Record<string, string> = {}
  for (const [key, message] of Object.entries(messages)) {
    if (result.error.issues.some((issue) => issue.path.at(-1) === key)) fields[key] = message
  }
  return { fields }
}

export type ProductRow = ProductDraft & {
  id: string
  created_at?: number
  updated_at?: number
}

export const exampleProducts: ProductRow[] = previewRows.map((row) => {
  const [size, unit] = row.package_label?.toLowerCase().split(" ") ?? ["", ""]
  return {
    ...emptyProduct,
    id: row.id,
    name: row.product_name,
    size,
    unit,
    unit_price: row.unit_price?.toString() ?? "",
  }
})
