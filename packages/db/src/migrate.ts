import { join } from "node:path"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { closeDb, db } from "./client"

try {
  await migrate(db, { migrationsFolder: join(import.meta.dir, "..", "migrations") })
} catch (error) {
  console.error("Migration failed", { error })
  process.exitCode = 1
} finally {
  // Without this the open pool keeps the process alive after the work is done.
  await closeDb()
}
