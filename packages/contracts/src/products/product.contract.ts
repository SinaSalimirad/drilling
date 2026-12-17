import { PRODUCT_UNITS, PROJECT_META_DATA_ORIGINS } from "@drilling/constants/product"
import { z } from "zod"

const packageValue = z.number().positive().max(9999.99).multipleOf(0.01)

export const productSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(128),
    unit: z.enum(PRODUCT_UNITS),
    size: packageValue,
    specific_gravity: packageValue.nullable(),
  })
  .superRefine((product, ctx) => {
    if (product.unit !== "equipment") return
    if (!Number.isInteger(product.size)) {
      ctx.addIssue({
        code: "custom",
        path: ["size"],
        message: "Equipment quantity must be an integer.",
      })
    }
    if (product.specific_gravity !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["specific_gravity"],
        message: "Equipment cannot have specific gravity.",
      })
    }
  })

export const productOriginSchema = z.enum(PROJECT_META_DATA_ORIGINS)
export type Product = z.infer<typeof productSchema>

// PostgreSQL numeric is transported as decimal text. Never coerce it to a JS float.
export const priceSchema = z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/)
