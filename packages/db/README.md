# PostgreSQL workspace

Run commands from the repository root with Bun. Drizzle Kit reads `src/schemas/index.ts` in this workspace. Both the generator and migration runner use `packages/db/migrations/`.

- `bun run db:generate` generates SQL and metadata. Review both before committing.
- `bun run db:migrate` applies pending migrations. Verify the connection target in [src/index.ts](src/index.ts) first. The pool reads the standard PostgreSQL PG environment variables supplied by Compose.

Server code imports `db` and `closeDb` from `@drilling/db`. Browser code can import enums from `@drilling/constants/well` and `@drilling/constants/rig`, and the rig contract from `@drilling/contracts/rigs`.

Each rig and well belongs to one project. Multiple wells may refer to the same rig within that project. The nullable reference records the current assignment only. Water depth is optional for offshore rigs and must be NULL for other rigs. Its unit is still undecided.

The current schemas define storage only. Inventory has no product or report association yet. Before enabling business writes, implement the applicable versioning, locking and audit requirements in [the database design](../../docs/architecture/04-database-design.md).
