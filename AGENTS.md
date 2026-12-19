# AGENTS.md — DMR

Daily Drilling & Mud Report (DDR/DMR). Repository-wide agent guidance.
Status: Consolidated through architecture documents 01–10, including updated folder-structure decisions and the owner-required TanStack Form policy — for owner review.

## 1. Start here

- Inspect the repository, applicable nested instructions, existing implementation, workspace exports, and actual package scripts before making changes.
- Read the relevant documents in the documentation map before designing or implementing a feature. These documents contain the detailed architecture; this file provides cross-cutting rules and navigation.
- For implementation, refactoring, debugging, architecture choices, and code review, apply the `maintainable-senior-code` skill. Locate its actual `SKILL.md` in the repository rather than assuming its installed path.
- Follow owner-approved decisions and the requested implementation scope. Approval of an architectural direction is not approval to implement every capability immediately.
- Treat illustrative examples, assumptions, proposed layouts, deferred features, and unspecified domain rules as non-final. If a material decision is missing or conflicting, explain the issue and obtain owner approval before adopting a new policy. Continue independent, authorized work where possible.
- The testing policy in Section 3 is an explicit owner requirement. It overrides any conflicting instruction to add or update tests in older documents, skills, templates, or workflows. Report such conflicts rather than following them.

## 2. Documentation map

| Document | Read when |
| --- | --- |
| `docs/architecture/01-tech-stack.md` | Selecting dependencies, frameworks, tooling, runtime or deployment conventions |
| `docs/architecture/02-color-ui.md` | Creating or modifying UI, theme tokens, component styles, charts, or engineering visualizations |
| `docs/architecture/03-folder-structure.md` | Creating features, moving files, or changing workspace and module boundaries |
| `docs/architecture/04-database-design.md` | Changing persistence, versioning, historical data, restoration, locks, audit, or cascade behavior |
| `docs/architecture/05-schema-and-validation.md` | Defining schemas, contracts, naming, types, validation, numeric precision, or error handling |
| `docs/architecture/06-unit-system.md` | Working with measurements, unit conversion, preferences, engineering formulas, precision, or measurement-related UI |
| `docs/modules/UNITS.md` | Implemented catalogue, presets, scoped preference API, display precision and Wellbore integration |
| `docs/modules/WELL-SETUP.md` | Integrated Well creation, Rig identity, Migration, assignment history and upgrade safeguards |
| `docs/modules/PERSISTENCE.md` | Operational persistence audit and verification boundaries |
| `docs/modules/WELLBORE.md` | Wellbore hierarchy, geometry, history and resolution |
| `docs/modules/PUMPS.md` | Mud Pumps, Triplex calculations, date-effective configuration, corrections and reporting reads |
| `docs/architecture/07-domain-model.md` | Designing entities, relationships, module ownership, date resolution, inventory, report aggregation, or entity lifecycles |
| `docs/architecture/08-authentication-and-authorization.md` | Implementing authentication, sessions, authorization, roles, permissions, project assignments, tenant isolation, or authentication audit |
| `docs/architecture/09-module-architecture.md` | Designing module boundaries, data ownership, inter-module communication, public interfaces, shared logic, module structure, or implementation order |
| `docs/architecture/10-api-architecture.md` | Designing API endpoints, request and response contracts, validation, error handling, middleware, queries, transactions, concurrency or API security |

The folder-structure document records owner-selected and delegated design decisions; inspect the actual repository before applying its target layouts. Delegated placement defaults remain reviewable and do not authorize implementing unrelated features. The tech-stack and color documents contain draft proposals. Do not treat unresolved entries as confirmed choices. Later approved decisions refine older proposals: shared contracts belong in `packages/contracts`, and unit logic belongs in the dedicated `packages/units` workspace. If a relevant document is missing, report the limitation; do not invent its contents.

## 3. Mandatory testing policy

**Do not create, generate, modify, or delete tests unless the project owner explicitly requests or authorizes that test work.**

- This includes unit, integration, API, component, end-to-end and regression tests; test fixtures, mocks, test snapshots, test data generators, test infrastructure, and testing dependencies.
- Do not introduce test-first/TDD as the default workflow. A request to implement, fix, or refactor a feature does not imply permission to write tests.
- Do not install test frameworks, create test configuration, add test scripts, or modify CI test infrastructure without explicit authorization.
- Running relevant existing tests, type checks, lint checks, and builds is allowed. Use actual repository commands. Do not use snapshot-update or other write modes that modify test artifacts without authorization.
- Identify recommended test coverage and unverified failure paths in the handoff without implementing those tests. Acceptance criteria and instructions to verify behavior do not authorize test creation.
- If existing tests fail or are absent, report the result. Do not modify or remove them to make checks pass. Never claim an unrun check succeeded.

## 4. Maintainable senior engineering

- Work at a pragmatic senior engineering level, approximately one level above the owner's strong mid-level TypeScript experience. Optimize for code the owner can understand, debug, modify, and extend independently.
- Prefer conventional TypeScript, descriptive domain names, explicit control flow, cohesive modules, and plain functions or composition where sufficient.
- Avoid speculative frameworks, pass-through layers, clever type-level programming, arbitrary file-size limits, and abstractions without a demonstrated requirement or approved design.
- Use precise types, explicit side effects, clear transaction boundaries, and runtime validation at untrusted boundaries. Avoid unsafe assertions, `any`, and suppression directives as shortcuts.
- Preserve existing patterns when they satisfy requirements. Do not sacrifice security, historical integrity, engineering accuracy, or correctness to make the code look simpler.
- Do not introduce new dependencies, frameworks, or significant architecture choices without owner approval. Explain the concrete need and trade-off before adding complexity.
- Apply the skill's maintainability guidance subject to the testing policy above. Do not generate tests simply because the skill recommends them.

## 5. Stack and workspace boundaries

Follow `docs/architecture/01-tech-stack.md` and `docs/architecture/03-folder-structure.md`, subject to approved refinements in the later documents.

| Workspace | Responsibility |
| --- | --- |
| `apps/api` | Elysia HTTP boundary, domain services, permissions, orchestration, report assembly and business mutations |
| `apps/web` | Vite/React frontend, feature UI, routing, forms, server-state integration |
| `apps/desktop` | Electron integration; reuse the web frontend rather than duplicating features |
| `packages/db` | Server-only PostgreSQL/Drizzle schemas, queries, migrations, transactions, shared versioning and persistence |
| `packages/contracts` | Browser-safe shared Zod request/response contracts and inferred types |
| `packages/constants` | Shared plain TypeScript constants and enum values |
| `packages/units` | Static unit registry, presets, conversions, branded types, compatibility, pure precision and preference resolution |
| `packages/calculations` | Pure engineering formulas with explicit oilfield units |
| `packages/ui` | Reusable UI components and measurement presentation controls |
| `packages/config` | Shared configuration where established by the repository |

- Use Bun, native Bun workspaces and TypeScript; do not add Nx or Turborepo. Preserve the approved Elysia/Eden/Zod, PostgreSQL/Drizzle, Vite/React/TanStack, shadcn/Tailwind and Electron direction. Respect the actual installed tooling and unresolved choices in the stack document.
- Use `apps/api/src/modules/` and `apps/web/src/features/`, with progressive cohesive layouts, explicit public exports and responsibility-based sharing. Do not create empty scaffolding. Keep `app.ts` composition separate from API `index.ts` runtime. Follow FS-001–016 for detailed placement.
- Keep database clients, credentials and server runtime code out of browser-safe packages, the web app and the Electron renderer. Eden may consume the Elysia `App` type via a type-only import, not the API runtime.
- Keep dependencies directional: contracts, calculations and shared UI can consume units as needed; units must not depend on the API, database, React, contracts, or calculations. Contracts must not import database schemas or API runtime code.
- Keep engineering calculations independent of UI, database and network state. Reuse shared rules instead of implementing independent versions in each app.
- Declare actual workspace dependencies and package exports deliberately. Do not assume every conceptual package or folder already exists, create empty scaffolding, or change unrelated workspace configuration.

## 6. Database, history and concurrency

An operational feature must not be considered implemented or complete unless its authoritative business data is connected to the backend and database, with applicable validation, scope enforcement, and historical integrity. Mock data and frontend-only state are not substitutes for operational persistence.

Follow the exact rules and acceptance criteria in `docs/architecture/04-database-design.md`.

- Preserve complete historical business states and recorded calculations. Distinguish stable entity IDs, version IDs, and snapshot values. Restore by creating a new version, never by rewriting history.
- Every successful save containing a real business change creates a coherent logical version. No-op, failed, or unsaved UI changes do not create committed business versions.
- Use the centralized TypeScript versioning infrastructure in `packages/db` for versioned mutations. Domain services own business rules; database transactions and constraints protect persistence integrity.
- Apply soft deletion and selective bitemporal tracking as specified. Distinguish effective operational time from recording time where applicable.
- Enforce pessimistic edit locks on applicable mutations. Verify lock ownership, expiry and expected version during the write transaction. Do not hold a database transaction open while a user edits a form.
- Use a selective audit trail with safe metadata and version references. Preserve transactional success events and relevant independent failure/security events as specified; never log secrets.
- Keep daily reports editable subject to permissions and locks. Finalized recap snapshots retain their historical state without locking their source reports.
- Cascade is user-controlled: source only, or all actually affected dependent reports. Require impact preview and explicit confirmation; revalidate stale plans and require renewed confirmation when needed. Acquire scoped locks at execution, not during preview. If any required record is locked by another session or a required write fails, abort the entire cascade. Commit all confirmed changes atomically or roll back all changes.
- Do not infer dependencies from chronological order alone. Do not introduce deferred physical version-table strategies, immutable structural sharing, recap regeneration, cascade undo, or unspecified discrepancy handling into initial implementation scope.

## 7. Schemas, contracts, validation and errors

Follow `docs/architecture/05-schema-and-validation.md`.

- Use shared, independent Zod contracts in `packages/contracts`; keep Drizzle schemas server-side. Do not generate API contracts from database schemas or expose raw database rows by default.
- Use consistent `snake_case` for data fields across SQL, Drizzle, Zod, JSON and corresponding frontend data. Use camelCase for functions and local variables, PascalCase for types/classes/components, and UPPER_SNAKE_CASE for constant tuples.
- Follow entity-based naming (`*.schema.ts`, `*.contract.ts`, `*.constant.ts`) and infer types from their authoritative schemas. Reuse approved shared enum constants; do not create a generic schema synchronization framework.
- Preserve persisted database names and enum labels unless an explicit migration changes them. Review both contracts and storage constraints when modifying a field.
- Validate at multiple layers: frontend feedback, shared Zod contracts at the API boundary, domain-service state/permission/lock/business checks, and database integrity constraints. Keep contracts free of I/O; validate merged state for applicable partial updates.
- Allowlist client-writable fields; do not trust client-supplied server-managed values, authorization context, or calculated canonical measurements. Distinguish missing values, `null`, zero and empty form text.
- Use the approved selective numeric precision direction: ordinary engineering calculations use `number`, discrete counts use integers, and precision-critical values use an approved exact representation. Reject non-finite values and enforce field-specific limits before persistence.
- Follow the approved advanced centralized error architecture incrementally. Use stable error codes and safe shared contracts; keep executable error handling server-side. Do not expose raw database errors, stack traces or secrets, or silently retry non-idempotent mutations. Exact error protocol, registry, localization, retry policies and dependencies remain open where not approved.

## 8. Measurements, units and calculations

Follow `docs/architecture/06-unit-system.md`.

- Persist the accepted original numeric value and unit together with its canonical oilfield value. Derive the canonical value on the backend and save both atomically. Preserve both in applicable history.
- Keep standard unit definitions, canonical mappings, presets and conversion rules in a static TypeScript registry in `packages/units`. Use a shared custom pure TypeScript conversion engine, including required linear and affine conversions. Reject incompatible units; distinguish temperature from temperature differences.
- Support Oilfield, SI, US Customary, Custom and future approved presets. Custom means mixing compatible units already supported by the registry, not defining new scientific units or conversion factors at runtime.
- Resolve persistent unit and display-precision preferences through `Project -> Well -> Module`. Support partial overrides, full detachment and reset to parent defaults. A child override must not modify its parent or sibling scopes. Do not add persistent user, report or organization preference levels without approval.
- Keep oilfield formula units explicit and use lightweight branded numbers plus runtime validation. Never bypass unit safety with arbitrary casts. Convert at defined boundaries and keep formulas pure.
- Preserve available calculation precision and avoid intermediate rounding. Do not feed display-rounded values back into calculations. Exact field storage scales, tolerances, and rounding policies require approved definitions.
- Use the same conversion engine in forms, tables, charts, reports, exports and the standalone converter. Inline measurement unit selection must not alter module, well or project defaults.
- Keep original, canonical, historical snapshot and active display units distinct. Display-only conversion or precision changes never alter stored business data or create report versions. Historical reports and finalized recaps preserve recorded effective units and precision.
- Never invent conversion factors, formulas, coefficients, reference assumptions, physical limits or unit definitions. Resolve missing engineering requirements with the owner before implementing them.

## 9. Domain ownership and reporting

Follow `docs/architecture/07-domain-model.md`.

- Organization is the highest ownership boundary; Project is the operational boundary and owns its wells. Enforce organization and project isolation server-side. Tenancy and authorization implementation details remain open.
- Rig and Well are distinct entities connected through temporal Rig Assignments. Preserve assignment history and follow DM-002 for Project ownership and non-overlapping assignments.
- Use hierarchical Wellbores, including parent references and branch points for sidetracks. Preserve geometry history and keep parent/child relationships within the same well and free of cycles.
- Support the approved comprehensive well geometry model. Use shared authoritative geometry for engineering calculations and visualization; do not create conflicting editable copies or build speculative geometry infrastructure.
- Daily Report belongs to Well and is an aggregator, not the owner of engineering data. Each module owns its data, rules and independent version history. Report assembly resolves the requested well and operational date and consumes module data; PDF rendering consumes the assembled model, not direct database queries or duplicated business rules.
- Default to `exact_date` for report data: if nothing was recorded for the requested day, leave the field or section empty. Use `last_valid_state` only for owner-approved exceptions; the active pump state is the approved example. Never infer additional exceptions, use future-effective records, fabricate daily records, or treat missing values as zero.
- Drilling Operations owns structured activity records and an independent daily narrative. A well can have multiple independent Mud Systems. Do not infer advanced lifecycle features or other unapproved domain behavior.
- Inventory is independent per Well. Preserve the meanings of `init` (initial stock already on the rig), `used` (consumed), `received` (sent from our warehouse to the rig and received), and `returned` (remaining rig stock returned to our warehouse). Derive daily, monthly, hole-section and total-well consumption from the same authoritative records; attribute daily consumption to the relevant section. Do not create independent editable aggregates or assume additional inventory transaction categories and reporting exceptions.
- Resolve current calculations through live inter-module dependencies using the latest applicable version for the relevant well and operational date, not the latest record across all dates. Avoid circular dependencies. Live calculation does not authorize rewriting saved results, historical report versions or finalized recaps; reproduce recorded history from its references and snapshots and apply approved cascade rules for saved changes.
- Use entity-specific lifecycle states, not a universal status enum or generic state-machine framework. Distinguish inactivity, archival and logical deletion. Exact states, transitions and project-completion rules remain open.

## 10. UI and presentation

- Follow the Stone / Graphite / Cobalt design direction and semantic tokens in `docs/architecture/02-color-ui.md`. Supporting tones, dark-theme details and unconfirmed UI proposals remain subject to owner approval.
- Use existing shadcn/Tailwind and React/TanStack patterns; prioritize dense, accessible engineering data entry and consistent web/desktop behavior. Keep labels, units, loading/error states and keyboard interactions clear. Do not use color as the only state indicator.
- **All application forms must use TanStack Form** in the shared web/desktop frontend. This includes login, CRUD, settings, engineering/report data entry, inline/bulk edit forms and calculator forms. Do not introduce React Hook Form, Formik, a custom form engine or duplicate form stores. Keep feature form composition local; use shared Zod contracts where appropriate, validate again on the API, and preserve explicit draft-to-payload mapping. Follow FS-003.7.
- Use TanStack Query for remote state and mutations, Router search state where suitable, and local React state for transient UI. Do not duplicate server data or form state in a global store.
- Keep conversion, calculations, data access and business rules outside presentation components. Use shared units, contracts and reusable components where appropriate. Do not hard-code scientific factors or duplicate validation across screens.

## 11. Development workflow and safety

1. Inspect the requested task, relevant documents, existing implementation, applicable invariants and actual scripts. For nontrivial work, briefly explain the focused implementation approach.
2. Make the smallest coherent change that satisfies the approved requirements. Preserve existing user changes; avoid unrelated refactors, speculative functionality and broad formatting churn.
3. Review validation, authorization, historical behavior, unit correctness, side effects, failure paths, and transaction boundaries as applicable. Recommend needed test coverage without writing tests unless explicitly authorized under Section 3.
4. Run relevant existing checks using actual repository scripts when available. Do not invent commands, suppress errors, weaken checks, or modify test artifacts to obtain a passing result.
5. Review the diff and update affected documentation when approved behavior changes and the documentation change is in scope. Report any remaining conflict rather than silently changing architectural policy.

Safety and change control:

- Never commit secrets, credentials or sensitive production data. Sanitize public errors and diagnostic output.
- Do not discard user changes, perform destructive database operations, or deploy to production without explicit authorization.
- Keep schema changes and migrations reviewable. Migration generation writes files and must be within the authorized task scope; inspect generated SQL. Do not apply migrations merely to verify a change.
- Do not add dependencies or run repository-wide migrations solely because an architecture document was approved.

## 12. Handoff and completion

Communicate in the owner's language; keep code identifiers and comments consistent with repository conventions. For meaningful work, report:

- What changed and the relevant file paths or symbols.
- Why the implementation fits the approved architecture; explain material trade-offs and unfamiliar techniques where useful.
- Actual checks run and their outcomes, including failures, blockers, and unverified behavior.
- Recommended additional verification or test coverage without generating unauthorized tests.
- Remaining assumptions, unresolved decisions and any scope limitations.

Keep small changes and handoffs proportionate. Do not claim completion of behavior that was not implemented or verified.

## 13. Open decisions and implementation scope

The documentation through `10-api-architecture.md`, together with the updated `03-folder-structure.md`, establishes architecture direction and the approved 28-capability catalogue, not a finalized physical schema, one-to-one module map, or mandate to implement everything now. In particular, authorization and multi-tenancy, report numbering and operational-day boundaries, detailed geometry and module contracts, inventory recording and financial policies, complete unit catalog and precision rules, lifecycle transitions, project completion, physical version storage, deferred cascade/recap features, offline/sync, test tooling/CI, and unresolved stack or UI choices require further decisions where relevant.

Prefer incremental vertical slices. Do not turn open decisions into requirements, and do not add new architecture or domain policies without owner approval. This file must remain a concise entry point; put detailed approved rules in the corresponding architecture document rather than duplicating them across instructions.