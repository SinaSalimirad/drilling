# Feature-based folder structure

Daily Drilling & Mud Report (DDR/DMR) · Version 0.1 · Draft · Owner: Sina

Group code by business capability inside each app. Use the same kebab-case name across the API and web app so developers can follow a feature from a screen to its database queries. Examples include `mud-reports`, `drilling-reports` and `inventory`.

The root tree shows the top level of the repository. The app trees show the proposed layout for the [tech stack](01-tech-stack.md). Add files as each feature needs them and keep tests beside the code they exercise.

## Root

```text
./
├── apps/
├── packages/
├── docs/
├── infra/
└── compose.yml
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
            ├── schema.ts
            ├── service.ts
            ├── service.test.ts
            └── repository.ts
```

`index.ts` starts the server. `app.ts` registers shared plugins and feature entry points and exports the Elysia `App` type. Each feature defines its HTTP handlers in `routes.ts` and Zod contracts in `schema.ts`.

Routes call the service, which uses the repository for persistence. Define the underlying tables in `packages/db/src/schemas/mud-reports.ts`. Keep database access on the server. If a form needs the same Zod schema, expose it through a browser-safe package export that loads only validation code.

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
├── db/
│   ├── drizzle.config.ts
│   ├── migrations/
│   └── src/
│       ├── schemas/
│       └── seed/
└── ui/
    └── src/
        ├── components/
        └── styles/
            └── tokens.css
```

## Documentation

```text
docs/
└── architecture/
    ├── 01-tech-stack.md
    ├── 02-color-ui.md
    └── 03-folder-structure.md
```

## Infrastructure

```text
infra/
├── docker/
└── nginx/
```

## Sharing code across features

- Import another feature through its public `index.ts`. Keep internal files private and avoid circular imports.
- Keep a report-specific field in `features/mud-reports/components/`. Move a reusable input into `packages/ui/src/components/` once multiple features need it.
- Put a formula shared by the API and web in `packages/calculations/src/` with tests for its units and boundary cases. Keep report submission rules in the API feature.
- Shared packages must remain independent of `apps/`. Keep app-specific setup in the app that owns it.

## Example change

To add a mud report field, update the table and migration if the value is stored. Update the Zod contract, repository and service rules, then connect the field in the web form through the typed client. Test validation and saving alongside the feature. Verify the same form in the browser and Electron.
