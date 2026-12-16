# Feature-based folder structure

Daily Drilling & Mud Report (DDR/DMR) · Version 0.1 · Draft · Owner: Sina

Group code by business capability inside each app. Use the same kebab-case name across the API and web app so developers can follow a feature from a screen to its database queries. Examples include `mud-reports`, `drilling-reports` and `inventory`.

The root tree shows the top level of the repository. The app trees show the proposed layout for the [tech stack](01-tech-stack.md). Add files as each feature needs them and keep tests beside the code they exercise.

## Root

Run `bun run check` for Biome checks across the repository. Use `bun run lint` for linting alone, `bun run format` to apply formatting or `bun run check:fix` to apply safe fixes and organize imports. Generated migrations are excluded.

```text
./
├── apps/
├── packages/
├── docs/
├── infra/
└── docker-compose.yml
```

## Web

```text
apps/web/
└── src/
    ├── main.tsx
    ├── app/
    ├── routes/
    │   ├── __root.tsx
    │   └── mud-reports/
    │       ├── index.tsx
    │       └── $reportId.tsx
    ├── lib/
    │   └── api.ts
    └── features/
        └── mud-reports/
            ├── index.ts
            ├── report-list.tsx
            ├── report-detail.tsx
            ├── components/
            │   ├── report-form.tsx
            │   ├── report-form.test.tsx
            │   └── report-table.tsx
            ├── queries.ts
            └── mutations.ts
```

`main.tsx` mounts React and imports the shared stylesheet. Keep providers in `app`, the Eden client in `lib/api.ts` and query keys and cache invalidation in each feature's `queries.ts` and `mutations.ts`.

TanStack Router files parse route parameters and compose screens through the feature's `index.ts`. Keep form behavior, table columns and data fetching inside the feature. Import the API's `App` with `import type` so server code stays out of the web bundle.

## API

```text
apps/api/
└── src/
    ├── index.ts
    ├── app.ts
    ├── plugins/
    └── features/
        └── mud-reports/
            ├── index.ts
            ├── routes.ts
            ├── service.ts
            ├── service.test.ts
            └── repository.ts
```

`index.ts` starts the server. `app.ts` registers shared plugins and feature entry points and exports the Elysia `App` type. Each feature defines its HTTP handlers in `routes.ts`. Both the API and web import shared Zod contracts through explicit exports such as `@drilling/contracts/rigs`.

Routes call the service, which uses the repository for persistence. Define the underlying tables in `packages/db/src/schemas/mud-report.schema.ts`. Keep database access on the server. Keep contracts browser-safe and independent of Drizzle and Elysia. See [Schema and validation](05-schema-and-validation.md).

## Desktop

```text
apps/desktop/
└── src/
    ├── main/
    └── preload/
```

Keep window creation and native integrations in `apps/desktop/src/main/`. Expose the required platform operations through `apps/desktop/src/preload/`. Electron loads the web build, so each report screen lives in one place. Both targets follow the [light-only UI specification](02-color-ui.md).

## Shared packages

```text
packages/
├── calculations/
│   └── src/
├── config/
├── constants/
│   └── src/
│       ├── rig.constant.ts
│       └── well.constant.ts
├── contracts/
│   └── src/
│       └── rigs/
│           └── rig.contract.ts
├── db/
│   ├── drizzle.config.ts
│   ├── migrations/
│   └── src/
│       ├── schemas/
│       └── seed/
├── ui/
│   └── src/
│       ├── components/
│       ├── lib/
│       └── styles/
│           ├── globals.css
│           └── tokens.css
└── units/
```

Use `@drilling/constants/rig` and `@drilling/constants/well` for domain enums. The [units workspace](../../packages/units/README.md) is reserved for the framework-independent unit registry and conversion logic. The calculations package will consume it for approved oilfield formulas.

## Documentation

```text
docs/
└── architecture/
    ├── 01-tech-stack.md
    ├── 02-color-ui.md
    ├── 03-folder-structure.md
    ├── 04-database-design.md
    ├── 05-schema-and-validation.md
    └── 06-unit-system.md
```

## Infrastructure

Run `docker compose up --build` from the repository root for local development. Nginx serves Vite at [localhost:8080](http://localhost:8080) and forwards [/api/health](http://localhost:8080/api/health) to Elysia's `/health`. Source edits reload through bind mounts. Rebuild after changing dependencies or configuration.

PostgreSQL listens on `127.0.0.1:5433` for host tools and `postgres:5432` inside Compose. The development defaults are database `mud_ops`, user `postgres` and password `postgres`. Set `DEV_PORT`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER` or `POSTGRES_PASSWORD` in the root `.env` to override defaults. Database initialization settings apply only to an empty volume.

Migrations do not run automatically. Use `docker compose down` to stop services and retain the database volume.

```text
infra/
├── docker/
└── nginx/
```

## Sharing code across features

- Import another feature through its public `index.ts`. Keep internal files private and avoid circular imports.
- Keep a report-specific field in `features/mud-reports/components/`. Move a reusable input into `packages/ui/src/components/` once multiple features need it.
- Put a formula shared by the API and web in `packages/calculations/src/` and specify its input and output units. Create tests only with explicit owner authorization. Keep report submission rules in the API feature.
- Shared packages must remain independent of `apps/`. Keep app-specific setup in the app that owns it.

## Example change

To add a mud report field, update the table and migration if the value is stored. Update the Zod contract, repository and service rules, then connect the field in the web form through the typed client. Test validation and saving alongside the feature. Verify the same form in the browser and Electron.
