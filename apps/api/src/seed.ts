import type { CreateProjectProduct, Movements } from "@drilling/contracts/inventory"
import { type CreateWellbore, createWellboreSchema } from "@drilling/contracts/wellbore"
import { closeDb, db, type Transaction } from "@drilling/db"
import { acquireLock, type Editor, type Resource } from "@drilling/db/history"
import { prepareDemo } from "@drilling/db/seed"
import { z } from "zod"
import { changePrice, createInventory, createProjectProduct } from "./modules/inventory"
import { changeName, createWellbore } from "./modules/wellbore"

const local = z.object({
  NODE_ENV: z.literal("development"),
  API_HOST: z.literal("127.0.0.1"),
  PGHOST: z.enum(["127.0.0.1", "localhost", "::1"]),
  PGDATABASE: z.string().min(1),
  INVENTORY_LOCAL: z.literal("true"),
  INVENTORY_ORGANIZATION_ID: z.uuid(),
  INVENTORY_PROJECT_ID: z.uuid(),
  INVENTORY_ACTOR_ID: z.uuid(),
})

function localDate(today: Date, daysAgo: number) {
  const date = new Date(today)
  date.setDate(date.getDate() - daysAgo)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-")
}

async function seed(tx: Transaction, editor: Editor) {
  const wells = await prepareDemo(tx, editor)
  if (!wells) return "Demo already present. No changes."
  const { directional, vertical } = wells

  async function guard(entity: Resource["entity"], row: { id: string; version: number }) {
    const lock = await acquireLock(tx, editor, { entity, entity_id: row.id }, 300)
    if (!lock) throw new Error("Demo edit lock unavailable")
    return { lock_id: lock.lock_id, expected_version: row.version }
  }
  function bore(wellId: string, input: CreateWellbore) {
    return createWellbore(editor, wellId, createWellboreSchema.parse(input), tx)
  }
  const main = await bore(directional.id, {
    name: "Original Bore",
    status: "completed",
    parent_wellbore_id: null,
    kickoff_md: null,
  })
  await changeName(
    editor,
    directional.id,
    main.id,
    { ...(await guard("wellbore", main)), name: "Main Bore" },
    tx,
  )
  const branch = await bore(directional.id, {
    name: "ST-01",
    status: "suspended",
    parent_wellbore_id: main.id,
    kickoff_md: { value: 1800, unit: "ft" },
  })
  await bore(directional.id, {
    name: "ST-02",
    status: "drilling",
    parent_wellbore_id: branch.id,
    kickoff_md: { value: 3000, unit: "ft" },
  })
  await bore(directional.id, {
    name: "ST-03",
    status: "planned",
    parent_wellbore_id: main.id,
    kickoff_md: { value: 1800, unit: "ft" },
  })
  await bore(vertical.id, {
    name: "Main Bore",
    status: "abandoned",
    parent_wellbore_id: null,
    kickoff_md: null,
  })

  async function product(
    name: string,
    unit: CreateProjectProduct["product"]["unit"],
    size: number,
    origin: CreateProjectProduct["origin"],
    price: string | null,
  ) {
    const row = await createProjectProduct(
      editor,
      { product: { name: `DMR Demo · ${name}`, unit, size, specific_gravity: null }, origin },
      tx,
    )
    if (price !== null)
      await changePrice(
        editor,
        row.id,
        { ...(await guard("project_product", row)), unit_price: price },
        tx,
      )
    return row.id
  }
  const barite = await product("Barite", "kg", 25, "local", "12.50")
  const bentonite = await product("Bentonite", "lb", 50, "local", "9.75")
  const lubricant = await product("Lubricant", "gal", 5, "foreign", "42.00")
  const meter = await product("Mud Balance", "equipment", 1, "foreign", null)
  await product("Soda Ash", "kg", 25, "local", null)

  const today = new Date()
  async function movement(
    { id: section_id, well_id: wellId }: { id: string; well_id: string },
    daysAgo: number,
    project_product_id: string,
    quantities: Movements,
  ) {
    await createInventory(
      editor,
      wellId,
      {
        operational_date: localDate(today, daysAgo),
        section_id,
        project_product_id,
        ...quantities,
      },
      tx,
    )
  }
  await movement(directional.surface, 2, barite, {
    initial: 120,
    received: 40,
    used: 18,
    returned: 0,
  })
  await movement(directional.surface, 2, bentonite, {
    initial: 80,
    received: 0,
    used: 12,
    returned: 0,
  })
  await movement(directional.intermediate, 1, barite, {
    initial: 0,
    received: 20,
    used: 32,
    returned: 4,
  })
  await movement(directional.intermediate, 1, lubricant, {
    initial: 10,
    received: 8,
    used: 2,
    returned: 0,
  })
  await movement(directional.production, 0, barite, {
    initial: 0,
    received: 0,
    used: 24,
    returned: 6,
  })
  await movement(directional.production, 0, bentonite, {
    initial: 0,
    received: 30,
    used: 8,
    returned: 0,
  })
  await movement(directional.production, 0, meter, {
    initial: 2,
    received: 0,
    used: 0,
    returned: 0,
  })
  await movement(vertical.surface, 0, barite, { initial: 60, received: 0, used: 10, returned: 50 })
  await movement(vertical.surface, 0, bentonite, {
    initial: 30,
    received: 0,
    used: 8,
    returned: 22,
  })
  return `Demo added for ${localDate(today, 2)} through ${localDate(today, 0)}.`
}

try {
  const config = local.parse(Bun.env)
  const editor: Editor = {
    organization_id: config.INVENTORY_ORGANIZATION_ID,
    project_id: config.INVENTORY_PROJECT_ID,
    actor_id: config.INVENTORY_ACTOR_ID,
    session_id: crypto.randomUUID(),
  }
  console.log(await db.transaction((tx) => seed(tx, editor), { isolationLevel: "read committed" }))
} catch (error) {
  if (error instanceof z.ZodError)
    console.error(
      "Invalid seed fields",
      error.issues.map((issue) => issue.path.join(".")),
    )
  else {
    const cause = error instanceof Error ? (error.cause ?? error) : undefined
    console.error(
      "Demo seed failed. Check local configuration, project scope and migrations.",
      cause instanceof Error && "code" in cause ? cause.code : "",
    )
  }
  process.exitCode = 1
} finally {
  await closeDb()
}
