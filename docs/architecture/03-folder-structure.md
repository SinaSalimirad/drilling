# Folder Structure and Workspace Boundaries

Daily Drilling & Mud Report (DDR/DMR) · Version 0.2 · Owner: Sina

Status: Owner-selected decisions through FS-003.5, owner requirement for all forms to use TanStack Form, and delegated completion of remaining folder-structure decisions. Remaining placement details are design defaults subject to owner review and actual repository inspection, not authorization to implement all capabilities.

This document refines the earlier feature-based layout using [tech stack](01-tech-stack.md), [database design](04-database-design.md), [contracts and validation](05-schema-and-validation.md), [units](06-unit-system.md), [domain model](07-domain-model.md), [authentication](08-authentication-and-authorization.md), [modules](09-module-architecture.md), [API](10-api-architecture.md) and root `AGENTS.md`. Those documents remain authoritative for domain and operational rules. Excel workbooks are the primary evidence for legacy behavior and engineering calculations; this document does not validate formulas or invent domain requirements.

## Decision log

| ID | Decision | Status |
| --- | --- | --- |
| FS-001.1 | Documented target, progressive implementation | Owner C |
| FS-001.2 | Native Bun workspaces | Owner A |
| FS-001.3 | Hybrid configuration ownership | Owner C |
| FS-001.4 | Hybrid environment configuration | Owner C |
| FS-001.5 | Ownership-based infrastructure | Owner C |
| FS-002.1 | API `modules/`, web `features/` | Owner C |
| FS-002.2 | Flat modules with cohesive submodules | Owner C |
| FS-002.3 | Progressive cohesive module structure | Owner C |
| FS-002.4 | Application and server separation | Owner B |
| FS-002.5 | Ownership-based Elysia plugins | Owner C |
| FS-002.6 | Dedicated API auth boundary | Owner B |
| FS-002.7 | Hybrid error architecture | Owner C |
| FS-002.8 | Explicit responsibility-based infrastructure | Owner C |
| FS-003.1 | Feature-based frontend | Owner B |
| FS-003.2 | Progressive application composition | Owner C |
| FS-003.3 | Hybrid file-based routing | Owner C |
| FS-003.4 | Progressive cohesive feature structure | Owner C |
| FS-003.5 | Centralized transport, feature-owned server state | Owner C |
| FS-003.6 | Local-first client state, explicit scope | Delegated |
| FS-003.7 | All forms use TanStack Form; feature-owned form composition | Owner requirement + delegated placement |
| FS-003.8 | Responsibility-based shared components and hooks | Delegated |
| FS-003.9 | Explicit frontend infrastructure ownership | Delegated |
| FS-004 | Desktop shell, preload and shared renderer | Delegated |
| FS-005 | Server-only database workspace | Delegated |
| FS-006 | Entity-based browser-safe contracts | Delegated |
| FS-007 | Plain TypeScript constants | Delegated |
| FS-008 | Dedicated pure units workspace | Delegated |
| FS-009 | Cohesive pure engineering calculations | Delegated |
| FS-010 | Shared UI primitives and measurement presentation | Delegated |
| FS-011 | Shared tooling configuration presets | Delegated |
| FS-012 | File naming conventions | Delegated |
| FS-013 | Public exports and import boundaries | Delegated |
| FS-014 | Local-first shared code placement | Delegated |
| FS-015 | Documentation organization | Delegated |
| FS-016 | Infrastructure and development workflow | Delegated |

## FS-001 — Monorepo root

```text
./
├── .agents/
│   └── skills/maintainable-senior-code/
├── .github/                       # only if needed
├── apps/
│   ├── api/
│   ├── web/
│   └── desktop/
├── packages/
│   ├── calculations/
│   ├── config/
│   ├── constants/
│   ├── contracts/
│   ├── db/
│   ├── ui/
│   └── units/
├── docs/
├── infra/
├── .dockerignore
├── .env.example
├── .gitignore
├── AGENTS.md
├── README.md
├── biome.json
├── bun.lock
├── compose.yaml
├── package.json
└── tsconfig.json
```

All trees in this document are illustrative target layouts, not mandatory scaffolds. Create files only when needed. Inspect existing workspace names, scripts and configuration before any move; preserve existing functional paths until a scoped migration is authorized. Use native Bun workspaces and root scripts; no Nx or Turborepo. Use a single root lockfile and explicit workspace dependencies. Root owns workspace orchestration, repository-wide Biome configuration and common commands. Each workspace owns its manifest, framework/build configuration and local TypeScript settings; reusable presets can live in `packages/config`. `bunfig.toml` is optional, not mandatory.

Environment variables belong to their consuming application; deployment variables belong to root or `infra/`. Commit only safe `.env.example` templates, never actual secrets. Validate required application environment configuration at startup; browser configuration is public and must contain no secrets. Production secrets are injected through deployment mechanisms. Do not treat `.env` loading behavior or Vite build-time variables as a runtime configuration protocol without verification. Dockerfiles live with their app; root Compose owns service coordination. Use the root build context when shared workspaces are needed.

## FS-002 — API

```text
apps/api/
├── src/
│   ├── auth/
│   │   ├── index.ts
│   │   ├── auth.routes.ts
│   │   ├── auth.service.ts
│   │   └── auth.plugin.ts
│   ├── config/
│   │   └── env.ts
│   ├── context/
│   │   └── request-context.ts
│   ├── errors/
│   │   ├── app-error.ts
│   │   ├── error-registry.ts
│   │   └── error-handler.plugin.ts
│   ├── logging/
│   ├── modules/
│   │   ├── rigs/
│   │   │   ├── index.ts
│   │   │   ├── rigs.routes.ts
│   │   │   └── rigs.service.ts
│   │   ├── wells/
│   │   └── daily-reports/
│   ├── plugins/
│   ├── app.ts
│   └── index.ts
├── .env.example
├── Dockerfile
├── package.json
└── tsconfig.json
```

- `app.ts` composes Elysia, registers plugins and public module routes, and exports the composed `App` type for Eden. Importing it must not start a listener or trigger migrations. `index.ts` owns runtime initialization, listen and graceful shutdown. Avoid a separate bootstrap layer unless justified.
- `modules/` is flat by default. Group cohesive submodules only when domain ownership warrants it. The 28 capabilities in MOD-002 are product scope, not a physical directory checklist; use the approved catalogue rather than inventing additional report modules from old examples. `daily-reports/` is illustrative; the actual domain mapping is not fixed here.
- Routes own HTTP input/output, validation and typed context integration; services own business operations, permissions, orchestration and transaction boundaries. Persistence stays in `packages/db`; module-local repository/query coordination is optional, not a required pass-through layer. Domain-specific policies, mappers, errors and helpers remain local when useful. Other modules use public operations and controlled reads under MOD-004/006; only the owner writes its business data.
- Use native Elysia plugins and lifecycle hooks, not a separate middleware framework. `plugins/` is for general HTTP integration such as CORS, request IDs and request logging. Auth and error plugins live with their respective owners; scope and registration order must be verified. Protected routes are the default, with explicit public exceptions. Do not rely solely on route guards for permissions.
- `auth/` owns identity, sessions, generic permission resolution and security integration. Domain-specific access rules stay with their modules. Auth persistence is in `db`; public auth schemas and static permission identifiers are in contracts and constants respectively. User/role administration workflows are placed by domain responsibility, not automatically in auth. Do not decide auth library or desktop exchange protocol here.
- `errors/` owns executable errors, server registry, mappings, safe serialization and handler; public codes/schema/types come from the contracts workspace without duplication. Domain conditions stay local. Keep diagnostic logging separate from audit persistence. Error classes should not need the HTTP framework; no raw SQL, stack traces or secrets in client responses.
- `config/`, `context/` and `logging/` have explicit responsibilities. Request context is small, typed and explicit; do not make it a service locator. Avoid global `shared/`, `utils/`, `helpers/` or `infrastructure/` catch-alls. New common code must have a concrete owner and reason.

A module starts with only necessary files. Example growth: `rigs.routes.ts` and `rigs.service.ts` can gain `rigs.policy.ts` or a cohesive subfolder as needed. Never require repository/controller/adapter classes or split files by arbitrary size limits. Use domain services, DB transaction primitives, shared contracts and calculations without duplicating their responsibilities.

## FS-003 — Web

```text
apps/web/
├── src/
│   ├── app/
│   │   ├── layouts/
│   │   │   ├── app-shell.tsx
│   │   │   └── auth-layout.tsx
│   │   ├── app.tsx
│   │   ├── providers.tsx
│   │   ├── query-client.ts
│   │   └── router.ts
│   ├── config/
│   │   └── env.ts
│   ├── features/
│   │   ├── rigs/
│   │   │   ├── index.ts
│   │   │   ├── rigs-screen.tsx
│   │   │   ├── rig-form.tsx
│   │   │   ├── rigs.queries.ts
│   │   │   └── rigs.mutations.ts
│   │   └── daily-reports/
│   ├── lib/
│   │   └── api.ts
│   ├── routes/
│   │   ├── __root.tsx
│   │   ├── _public/
│   │   │   ├── route.tsx
│   │   │   └── login.tsx
│   │   └── _authenticated/
│   │       ├── route.tsx
│   │       ├── index.tsx
│   │       ├── rigs.tsx
│   │       └── wells/
│   │           ├── index.tsx
│   │           └── $wellId.tsx
│   ├── routeTree.gen.ts            # generated, not manually edited
│   └── main.tsx
├── .env.example
├── components.json                 # if required by actual shadcn setup
├── Dockerfile
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

### FS-003.1–4 — Composition, routes and features

Use feature-first organization, not full Feature-Sliced Design. `main.tsx` mounts React and imports shared styles. `app/` owns composition, stable Router/QueryClient instances, global providers and app-specific shell/layout/navigation. Local providers stay local. Route files own route params, search validation, guard/loader orchestration and screen composition; use feature public exports. They do not implement engineering forms, entire screens or business rules. Use hybrid file-based TanStack Router layouts, pathless public/protected groups and one route tree for browser and Electron. URL names are illustrative; exact navigation and platform history/deep linking remain open. Exclude generated route code from manual edits and applicable formatter/linter rules. Do not use frontend guards as authorization enforcement.

Features own their screens, forms, columns, Query/Mutation definitions, local hooks and UI state. Start flat; introduce `screens/`, `components/`, `forms/` or cohesive subfeatures only when needed. A complex report may compose engineering features but must not take ownership of their source data (DM-006). Frontend and API domain names align when genuinely corresponding; do not force one-to-one mapping. Avoid broad barrels, deep imports and circular feature dependencies.

### FS-003.5 — Server state and API client

- Configure Eden once in `lib/api.ts`; import the API `App` only via `import type`. Avoid a handwritten parallel API client or redundant endpoint wrappers. A small transport/error adapter is acceptable only for a concrete platform or shared normalization need.
- `app/query-client.ts` owns shared TanStack Query defaults. Each feature owns query keys/options, mutations and targeted invalidation. Reuse query definitions for loaders and screens. Cross-feature invalidation is explicit via the affected owners' public interfaces or a coordinating feature, not private imports or an event bus.
- Query keys include effective organization/project/well/entity scope, search parameters and temporal mode/version where relevant. On logout or scope changes cancel relevant in-flight requests, prevent old results from resurfacing and clear/segregate protected cache. Never trust cache for authorization or locking.
- TanStack Query is the authoritative client cache of remote state; do not duplicate it in generic stores. Form drafts are separate working data. Persistent server-state caching is off by default. Mutation retries off by default; opt in only for operations proven safe under API-011. Optimistic changes are selective, not default, and cannot present uncommitted engineering changes as saved. Use actual server results and relevant invalidations after writes; handle stale version/lock and cascade preview conflicts explicitly.
- Cache timing, transport credential mechanism and exact error integration are implementation details to review against API/AUTH docs and installed versions; no additional dependency or offline capability is approved.

### FS-003.6 — Client state ownership

| State | Owner / mechanism |
| --- | --- |
| Remote records, session response, preferences from API | TanStack Query / approved session integration |
| Filters, search, pagination, shareable navigation | Router search params where suitable |
| Unsaved field values, touched/dirty state, validation | TanStack Form |
| Local UI state, dialogs, toggles, transient interactions | Local React state / reducer |
| Feature-wide transient state | Closest owning feature; context only if necessary |
| App-wide transient UI state | App-level owner only when genuinely global |

Do not add Zustand or another global state library now. Do not persist sensitive state or draft reports automatically; offline, draft persistence, recovery and sync require separate decisions. Keep UI preferences distinct from persistent engineering unit/precision preferences defined in UM-005. Avoid a second source of truth for form or server data.

### FS-003.7 — Forms and validation (mandatory owner requirement)

**Every application form must be managed by TanStack Form, including authentication, CRUD, settings, report/engineering data entry, inline edit forms, bulk edit forms and calculator inputs when presented as forms.** Use the same implementation for browser and Electron. Do not use React Hook Form, Formik, a custom form engine, unmanaged submit handlers as a parallel form system, or a duplicate global form store. Ordinary non-form controls (e.g. sidebar toggle or table sorting) do not need a form instance.

- Form composition, initial values, field behavior, UI validation, submission mapping and domain-specific fields belong to the owning feature (`rig-form.tsx`, `forms/` or a cohesive subfeature). Begin with TanStack Form's native primitives; extract a thin common form binding only when repeated real requirements justify it. No speculative generic form builder.
- Use shared Zod contracts where input semantics match. Local form schemas may represent draft text, conditional inputs or UI-only fields; map explicitly to the canonical request shape and validate at submit. Do not force raw form text into numeric API types or change contracts for UI convenience. Preserve `snake_case` data fields, missing vs null vs zero, and distinguish original measurement value/unit from backend-derived canonical value.
- TanStack Form owns field state and client feedback. Query mutations own remote writes; API validates public contracts again, enforces permission, domain rules, locks/version and storage integrity. Normalize server field/domain errors using the shared public error contract, not message matching. Bind errors to fields or form-level messages as appropriate. Prevent unintended duplicate submissions. Keep drafts on recoverable failure; only reset/reinitialize at explicit appropriate boundaries; do not overwrite dirty input on background refetch.
- Multi-section forms use a cohesive owning form where the actual save boundary is shared; independently saved domains have their own forms. Do not make a whole Daily Report a single atomic mutation merely for UI convenience. Respect the approved lock, version and cascade workflows. Display and keyboard behavior must be accessible and consistent.
- `packages/ui` owns reusable visual inputs, labels, unit selectors and error presentation, not business schemas or submission behavior. Keep any TanStack Form adapter minimal and at the narrowest owner; UI primitives need not depend on form state. Backend is authoritative for calculations saved as engineering data. Do not write or modify tests without explicit authorization.

### FS-003.8–9 — Shared UI and frontend infrastructure

Reusable domain-neutral UI goes in `packages/ui`; application-specific shell and navigation stay in `app/`; feature-specific components/hooks stay local. When multiple features need an application-specific capability (e.g. session integration or platform detection), extract into a clearly named app-local owner, not a global miscellaneous `hooks/`, `utils/` or `shared/` directory. `lib/api.ts` is an explicit existing integration location, not a catch-all. Browser public environment parsing belongs to `config/`. Keep platform adapters narrowly scoped when needed; no Node/Electron runtime imports in the shared browser renderer. Keep app-specific error mapping separate from the shared error schema. Static assets may live in the owning feature, `src/assets/` or `public/` according to actual bundling needs. No speculative assets or service layers.

## FS-004 — Desktop

```text
apps/desktop/
├── src/
│   ├── main/
│   │   ├── index.ts
│   │   ├── windows/
│   │   ├── auth/
│   │   └── ipc/
│   └── preload/
│       └── index.ts
├── package.json
└── tsconfig.json
```

Electron owns process startup, windows, OS integration, packaging and secure browser-based authentication integration (AUTH-008). The preload exposes minimal validated, explicitly allowlisted capabilities to the shared web renderer; main owns privileged operations and IPC validation. Keep credentials out of renderer JavaScript where practical; never persist session credentials in localStorage. Preserve context isolation, sandboxing and disabled renderer Node integration; do not expose generic IPC or filesystem APIs. Validate IPC senders, payloads and navigation according to the final security design. Renderer consumes a browser-safe typed bridge only where needed; locate its declarations with the consuming boundary and avoid duplicated contracts. `apps/web` remains the single feature UI; no duplicate desktop renderer features or direct DB access. Do not fix callback mechanism, credential storage, history, offline, installer tooling, auto-update or packaging configuration until the relevant decision is resolved. No additional workspace is required.

## FS-005 — Database package

```text
packages/db/
├── migrations/                     # generated SQL and metadata
├── src/
│   ├── schemas/
│   │   ├── shared/
│   │   │   └── columns.schema.ts
│   │   ├── rig.schema.ts
│   │   ├── well.schema.ts
│   │   └── index.ts
│   ├── queries/                    # cohesive entity/domain queries as needed
│   ├── versioning/
│   ├── locking/
│   ├── audit/
│   ├── seed/
│   ├── client.ts
│   ├── transactions.ts
│   └── index.ts
├── drizzle.config.ts
├── package.json
└── tsconfig.json
```

Server-only Drizzle/PostgreSQL persistence. Schemas describe physical tables, enums, relations and constraints; use singular entity filenames per SV-003 and existing persisted naming per SV-002. Direct schema imports avoid index cycles; aggregate schema exports for Drizzle Kit. Domain data access lives here with cohesive explicit queries; no generic CRUD repository requirement. Domain owners determine write permissions, lifecycle rules and orchestration. Shared versioning/restore, locks, transactional audit and transaction primitives live here per DB-010/011, not copied into services. Lock/version checks and writes occur in the required transaction; never keep DB transactions open during form edits. API validates actor/scope; scoped data access enforces appropriate isolation. No dependency on API, React or browser code; do not import public Zod contracts to generate tables. Seed code is explicit and opt-in, not automatic startup behavior. Migrations are reviewed and applied explicitly; no destructive or unauthorized migrations. Exact physical history/lock schema and adapter API are open. Diagnostic logs do not belong in audit tables.

## FS-006 — Contracts package

```text
packages/contracts/
├── src/
│   ├── rigs/
│   │   ├── rig.contract.ts
│   │   └── index.ts
│   ├── wells/
│   │   ├── well.contract.ts
│   │   └── index.ts
│   ├── errors/
│   │   ├── error.contract.ts
│   │   ├── error-codes.ts
│   │   └── index.ts
│   └── index.ts                   # only intentional root exports
├── package.json
└── tsconfig.json
```

Browser-safe Zod request/path/query/response/error contracts and inferred public payload types. Entity-specific contracts grouped by plural feature directory; use singular entity filenames. Define only implemented operations; split related schemas when justified. Use constants and units as appropriate; no Drizzle, database schemas, API runtime, React, I/O or internal service types. Public error codes are a single authoritative set, consumed by the server registry; no duplicate code lists. Shared contract fields use `snake_case`. API must validate public responses and project only allowed fields. Do not create generated DB-to-API DTOs or parallel handwritten types.

## FS-007 — Constants package

Define shared domain enum values once in the entity's `*.constant.ts` file and expose the tuple through an explicit package export. For example, `@drilling/constants/member` exports `MEMBER_TYPES`. Drizzle uses `pgEnum("member_type", MEMBER_TYPES)` and any corresponding Zod contract uses `z.enum(MEMBER_TYPES)`. Keep the Drizzle and Zod definitions in their respective workspaces.

```text
packages/constants/
├── src/
│   ├── rig.constant.ts
│   ├── well.constant.ts
│   ├── permission.constant.ts
│   └── index.ts                   # if needed
├── package.json
└── tsconfig.json
```

Plain TypeScript domain enum tuples, static permission identifiers and shared immutable values with a genuine cross-workspace need. No application secrets, runtime config, permission enforcement, database or React dependencies. Unit definitions belong to units; formula coefficients belong with approved formulas unless truly shared scientific definitions have an identified owner. Public error codes belong with error contracts. Keep values stable and do not silently normalize persisted labels.

## FS-008 — Units package

```text
packages/units/
├── src/
│   ├── registry/
│   │   ├── length.ts
│   │   ├── pressure.ts
│   │   ├── density.ts
│   │   ├── volume.ts
│   │   └── temperature.ts
│   ├── systems/
│   │   ├── oilfield.ts
│   │   ├── si.ts
│   │   └── us-customary.ts
│   ├── types.ts
│   ├── convert.ts
│   ├── precision.ts
│   ├── preferences.ts
│   └── index.ts
├── package.json
└── tsconfig.json
```

Follow UM-012: pure TypeScript registry, canonical definitions, compatible units, presets, branded values, conversions, precision and preference-resolution functions. Group registry by quantity; add only verified definitions. No React, Zod contracts, DB, API, Elysia or calculations dependency. Preference persistence belongs to DB; authorization and authoritative conversions belong to API. Preserve original and canonical representations; display-only changes do not create data versions. Do not invent units/factors or rounding. No external conversion dependency or separate unit packages are introduced.

## FS-009 — Calculations package

```text
packages/calculations/
├── src/
│   ├── hydraulics/
│   ├── volume-capacity/
│   ├── pressure/
│   └── index.ts
├── package.json
└── tsconfig.json
```

Group pure engineering formulas by cohesive calculation family, not a giant formula file or mandatory folder per catalogue capability. Each implemented formula declares inputs, outputs, oilfield units, assumptions, valid domain and reference/provenance; use branded types and unit helpers. Reject invalid inputs according to approved rules. Keep full computation precision; no UI rounding in intermediate math. No DB, API, React, network, hidden global state or report persistence. API services assemble inputs from authoritative data and save approved results/version references; web can use the same pure formulas for previews. Preview is not an authoritative saved result. Catalogue/folder names do not approve any formula. Verify legacy workbook logic against engineering requirements before implementing it.

## FS-010 — UI package

```text
packages/ui/
├── src/
│   ├── components/
│   │   ├── button.tsx
│   │   ├── input.tsx
│   │   └── measurement-input.tsx
│   ├── lib/
│   │   └── utils.ts                # only actual shadcn class helper if needed
│   ├── styles/
│   │   ├── globals.css
│   │   └── tokens.css
│   └── index.ts                   # optional intentional exports
├── components.json                # only if required by actual setup
├── package.json
└── tsconfig.json
```

Shared React/shadcn/Tailwind primitives, tokens and reusable presentation/measurement controls. Follow the light-only direction in 02-color-ui; unresolved theme decisions remain open. Components accept explicit props and expose accessibility/validation states; they do not call API, own feature data, enforce permissions, contain report submission rules, or duplicate unit conversion. Use units for measurement presentation; keep form management in TanStack Form with feature owners, not in generic UI. A narrow `lib/utils.ts` for an established shadcn class utility is an explicit exception to catch-all avoidance, not a general helper collection. Keep shared CSS/assets browser-safe and ensure both targets consume the same styles. No feature or app imports.

## FS-011 — Config package

```text
packages/config/
├── typescript/
│   └── base.json
└── package.json
```

Reusable tooling presets only where actually consumed by multiple workspaces. Root retains monorepo tooling and common commands; workspace retains framework-specific config. Add runtime-specific TypeScript presets only when needed. No runtime application settings, credentials, env loader, business constants or dependency umbrella. Actual TypeScript module resolution and build config must match the installed toolchain; do not introduce new tooling just for uniformity.

## FS-012 — File naming

| Concern | Convention / example |
| --- | --- |
| Feature/module folder | plural kebab-case where natural: `rigs/`, `daily-reports/` |
| API module role files | `rigs.routes.ts`, `rigs.service.ts`, `rigs.policy.ts` |
| DB table definitions | singular entity `rig.schema.ts` |
| Contracts / constants | `rig.contract.ts`, `rig.constant.ts` |
| React UI file | `rig-form.tsx`, `rigs-screen.tsx` |
| Query / mutation definitions | `rigs.queries.ts`, `rigs.mutations.ts` |
| Hook | `use-rig-selection.ts` (function `useRigSelection`) |
| Infrastructure role file | `request-id.plugin.ts`, `request-context.ts` |
| Explicit public entry | `index.ts` where required |
| Data fields | `snake_case` across SQL, Drizzle, Zod, JSON and UI data |
| Variables/functions | `camelCase` |
| Components/types/classes | `PascalCase` |
| Shared constant tuples | `UPPER_SNAKE_CASE` |

Use native TanStack Router filenames (`__root.tsx`, `$wellId.tsx`, `route.tsx`, etc.), generated names and conventional tool-required filenames as exceptions. Preserve persisted names. No broad rename solely for stylistic consistency; migrate old paths deliberately when touching affected code. Tests, if separately authorized, colocate according to actual conventions; do not create, change or delete any test artifact without explicit authorization.

## FS-013 — Public exports and import boundaries

Use explicit package exports and declare actual dependencies with `workspace:*`. Existing package scope is illustrated as `@drilling/*`; inspect the repository before changing it. Expose purpose-specific public paths such as `@drilling/contracts/rigs` and `@drilling/constants/rig`. Do not export every private file via wildcard or root barrels. Feature/module `index.ts` exposes only supported operations/screens/query definitions. Internal code imports local implementation directly rather than re-entering its own public barrel. Cross-feature/module code uses public interfaces; MOD-004 controlled DB reads are the explicit server-side exception to domain-private implementation access.

| Consumer | Allowed direction, when needed |
| --- | --- |
| API | db, contracts, constants, units, calculations; public API module interfaces |
| Web/shared renderer | UI, contracts, constants, units, calculations; API App type only via Eden |
| Desktop main/preload | browser-safe contracts/constants as required; no direct DB or API runtime import |
| db | constants/units when needed for persistence; no app imports or public contracts as schema source |
| contracts | constants, units |
| calculations | units; pure shared constants only when justified |
| UI | units and presentation dependencies; no app imports |
| units | no other domain workspace dependency by default |
| constants | no app or domain workspace dependencies |
| config | tooling-only, consumed at configuration time |

No server runtime or credentials in browser-safe packages. No circular dependencies. No runtime app-to-app imports; desktop consumes the web build as an artifact, not API runtime. Type-only API coupling must not leak server code into the renderer. Avoid importing broad package roots when focused exports exist. Inspect actual resolution and build output; no new boundary-enforcement dependency or test framework is authorized.

## FS-014 — Shared code placement

Local first, extract by responsibility and demonstrated need. Keep business rules with the owning domain; shared infrastructure does not become a domain owner. Domain consumers reuse public operations rather than copying rules. Prefer an existing package over a new workspace. Avoid catch-all directories, duplicate service wrappers, generic repository frameworks, custom DI/event buses, speculative abstraction and arbitrary file-size limits. Apply `maintainable-senior-code` and the testing policy in `AGENTS.md`.

Example: a report-specific field stays in its feature form. A domain-neutral measurement input can move to UI after real reuse; conversion remains in units. A pure approved formula moves to calculations, not UI or contracts. Report submission stays with the API owner; aggregation resolves module data per exact-date and temporal rules in DM-006/007/011.

## FS-015 — Documentation

```text
docs/
└── architecture/
    ├── 01-tech-stack.md
    ├── 02-color-ui.md
    ├── 03-folder-structure.md
    ├── 04-database-design.md
    ├── 05-schema-and-validation.md
    ├── 06-unit-system.md
    ├── 07-domain-model.md
    ├── 08-authentication-and-authorization.md
    ├── 09-module-architecture.md
    └── 10-api-architecture.md
```

Root `AGENTS.md` is concise cross-cutting guidance and documentation map; `.agents/skills/maintainable-senior-code/SKILL.md` provides implementation guidance. Architecture docs own decision details and statuses. Retain the numbered filenames and cross-links. Add domain/engineering/reference documentation only when real content exists; cite primary Excel workbook/sheet/cell or approved engineering reference and distinguish legacy observation from approved target behavior. Do not commit sensitive raw customer reports without explicit authorization. Update affected documents when authorized decisions change. Do not treat draft examples as approvals or duplicate conflicting rules in multiple documents.

## FS-016 — Infrastructure and development workflow

```text
./
├── apps/api/Dockerfile
├── apps/web/Dockerfile
├── infra/
│   └── nginx/
│       └── nginx.conf
├── compose.yaml
├── .dockerignore
└── .env.example
```

Dockerfiles colocate with their app; shared reverse proxy configuration lives under `infra/`; Compose coordinates the system at root. Use root build context for workspace dependencies, exclude secrets and irrelevant files from image context, and inspect actual build/run scripts. Compose filename target is `compose.yaml`; do not maintain a second competing file. Existing `docker-compose.yml` may remain until a scoped rename is authorized. App-specific packaging stays with desktop. No Kubernetes/Terraform, production topology, CI or additional infrastructure is prescribed.

The previous document recorded a local development setup: Nginx at `localhost:8080`, `/api/health` forwarded to Elysia `/health`, PostgreSQL host `127.0.0.1:5433` and service `postgres:5432`, database `mud_ops`, root deployment overrides `DEV_PORT`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`. These are legacy development conventions to verify against actual Compose, not new production defaults or proof that these services are running. Do not use development credentials in production. Bind mounts/reload and rebuild behavior depend on actual Docker configuration. Migrations are never automatically run merely on startup or verification. Database volumes are retained on ordinary shutdown; do not perform destructive reset without authorization.

Use existing root scripts after inspecting `package.json`. Previous documented commands: `bun run check`, `bun run lint`, `bun run format`, `bun run check:fix`, `docker compose up --build` and `docker compose down`. Apply formatting/fixes only within authorized scope; exclude generated migrations and route tree from inappropriate automated rewrites. Never invent passing check results. No test creation/modification/deletion or test tooling changes without owner authorization.

## Implementation sequence and acceptance checks

Follow MOD-010: minimal foundation, then dependency-aware vertical slices, not all 28 capabilities at once. For an authorized form-backed feature: inspect domain requirements and primary evidence, update DB schema/migration if needed, define public contracts, implement owner API rules and transactional writes, connect feature-owned Query/Mutation and TanStack Form, then expose a thin route and verify web/desktop behavior. Do not move unrelated code or create empty folders.

Review before implementation/handoff:

- Actual workspace layout, package exports and installed versions match or have a scoped migration plan.
- No circular imports or browser bundling of DB/server runtime; shared renderer is not duplicated.
- API/domain/persistence and UI/form/state ownership remain explicit; all forms use TanStack Form.
- Contracts, field naming, security, locks, history, units, precision and report ownership preserve approved rules.
- Verify only authorized existing checks and report failures, missing coverage and unverified behavior; do not create tests automatically.

## Remaining decisions and verification limits

This completes folder-structure design, not implementation. FS-003.6–9 and FS-004–016 use delegated engineering judgment for placement and conventions. Examples, exact filenames beyond agreed conventions, and module mappings remain adaptable. Actual source repository, manifests, versions and build configuration were not supplied for this review; no source files, dependencies, migrations, tests or Excel files were changed. No runtime checks, builds or engineering formula validation were performed. Unresolved stack choices (chart library, installer, test/CI), auth protocol and session details, offline behavior, navigation/desktop history, cache timings, physical DB design, domain-specific policies and calculation definitions remain subject to their governing docs and owner approval.
