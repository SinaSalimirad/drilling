# PostgreSQL workspace

Run from the repository root with Bun. Export `DATABASE_URL` in the shell for the intended PostgreSQL database before running migrations.

- `bun run db:generate` generates SQL and metadata from the schema. Review both before committing.
- `bun run db:migrate` applies pending migrations to `DATABASE_URL`.
- `bun test` runs the schema integration test only when `TEST_DATABASE_URL` points to a migrated test database. Use a disposable database. The test rolls back its fixture data.

The API can import `createDb` and `schema` from `@drilling/db`. Create one pool at server startup when needed and call `closeDb()` at shutdown. Browser code can import well and rig constants from `@drilling/constants/well`.

Each rig and well belongs to one project. Multiple wells may refer to the same rig within that project. The nullable reference records the current assignment only. Water depth is optional for offshore rigs and must be NULL for other rigs. Its unit is still undecided.

The initial migration defines storage only. Inventory has no product or report association yet. Before enabling business writes, implement the applicable versioning, locking and audit requirements in [the database design](../../docs/architecture/04-database-design.md).
