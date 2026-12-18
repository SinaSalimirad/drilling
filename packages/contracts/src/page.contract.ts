import { z } from "zod"

export const pageQuery = z.strictObject({
  page: z
    .string()
    .regex(/^[1-9]\d{0,6}$/)
    .optional(),
  page_size: z
    .string()
    .regex(/^(?:[1-9]\d?|100)$/)
    .optional(),
})

export const pageInfo = {
  page: z.int().positive(),
  page_size: z.int().positive(),
  total_items: z.int().nonnegative(),
  total_pages: z.int().nonnegative(),
}
