import * as z from "zod"

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production"]).default("development"),
  API_HOST: z.union([z.ipv4(), z.ipv6(), z.hostname()]).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).default("http://localhost:5173"),
})

export type Env = z.infer<typeof envSchema>

export const env = envSchema.parse(Bun.env)
