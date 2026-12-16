# Schema Naming and Validation

Status: Approved architectural direction — initial implementation guidance

This document defines the schema, validation, typing, numeric precision, and API error architecture for DMR. It supersedes earlier guidance that places shared Zod contracts inside API features. Follow `AGENTS.md` and `04-database-design.md` alongside this document.

## Decision log

| ID | Decision |
| --- | --- |
| SV-001 | Shared Contracts Package |
| SV-002 | Unified snake_case |
| SV-003 | Entity-based Explicit Naming |
| SV-004 | Independent Contracts |
| SV-005 | Layered Validation |
| SV-006 | Schema-first Type Inference |
| SV-007 | Selective Numeric Precision |
| SV-008 | Advanced Error Architecture |

## SV-001 — Shared Contracts Package

- Keep shared request and response Zod contracts in `packages/contracts`. Both the web app and API consume this workspace.
- Contracts must be browser-safe. Do not import Drizzle, database schemas, API runtime code, React, or other server-only modules into contracts.
- Keep PostgreSQL table definitions in `packages/db/src/schemas`. Database access remains server-only.
- Reuse existing shared enum values from `packages/constants` where appropriate. Keep the constants workspace independent of applications.
- Declare actual workspace dependencies using `workspace:*` and expose contracts through intentional package exports. Do not import shared schemas through API feature paths.
- The web app may import the Elysia `App` type using `import type` for Eden; it must not import the API runtime.

Suggested layout (create only files needed by implemented features):

```text
packages/
  db/src/schemas/
    rig.schema.ts
    well.schema.ts
    index.ts
    shared/columns.schema.ts
  contracts/src/
    rigs/
      rig.contract.ts
      index.ts
    wells/
      well.contract.ts
      index.ts
    index.ts
  constants/src/
    rig.constant.ts
    well.constant.ts
```

The existing package scope and exports should be inspected before implementation. This layout does not authorize creating empty feature directories or changing unrelated workspace configuration.

## SV-002 — Unified snake_case

Use the same `snake_case` spelling for SQL columns, Drizzle properties, Zod data fields, API JSON fields and corresponding frontend data properties. Do not add a casing conversion layer.

| Item | Convention | Examples |
| --- | --- | --- |
| SQL table | Plural snake_case by default | `projects`, `mud_reports` |
| Drizzle table export | Plural camelCase | `rigs`, `mudReports`, `inventories` |
| Data field / SQL column | snake_case | `project_id`, `water_depth`, `created_at` |
| Primary key | `id` | `rigs.id` |
| Foreign key field | Referenced entity + `_id` | `well_id`, `rig_id` |
| SQL enum | Singular entity and field, snake_case | `rig_type`, `well_designation` |
| Enum export | camelCase | `rigType`, `wellDesignation` |
| Allowed values tuple | UPPER_SNAKE_CASE | `RIG_TYPES`, `WELL_DESIGNATIONS` |
| Local variable / function | camelCase | `currentRig`, `getRigById` |
| Type / class / React component | PascalCase | `CreateRigInput`, `RigForm` |

Preserve existing persisted names, including the collective SQL table `inventory` with TypeScript export `inventories`, and enum labels such as `gas injection` and `water_injection`, if present. Do not normalize stored values or rename database objects without an explicit migration.

Reuse existing shared UUID and timestamp column definitions where applicable. Import referenced tables directly from their schema files and expose tables and enums through the schema index configured for Drizzle Kit.

For explicitly named constraints, start with the SQL table name and describe the rule, using `_fk` and `_unique` for foreign key and unique constraints respectively. Examples from the existing documentation: `wells_project_rig_fk`, `rigs_project_id_id_unique`, `rigs_water_depth_offshore_only`. Ordinary inline foreign keys may retain generated names.

## SV-003 — Entity-based Explicit Naming

Use singular kebab-case entity filenames and explicit responsibility suffixes.

| File | Responsibility |
| --- | --- |
| `rig.schema.ts` | Drizzle table definitions |
| `rig.contract.ts` | Zod contracts and inferred types |
| `rig.constant.ts` | Entity constants / enum values where needed |

Use plural feature directories such as `rigs/`. Keep related create, update, query and response contracts and their inferred types together until actual complexity justifies splitting them. Only define contracts needed by implemented operations.

| Purpose | Contract | Type |
| --- | --- | --- |
| Create | `createRigSchema` | `CreateRigInput` |
| Update | `updateRigSchema` | `UpdateRigInput` |
| Query | `rigQuerySchema` | `RigQuery` |
| Response | `rigResponseSchema` | `RigResponse` |

## SV-004 — Independent Contracts

- Define Drizzle tables and Zod contracts explicitly and independently. Do not generate Zod contracts from Drizzle or import database schemas into the contracts workspace.
- Storage definitions and API contracts serve different purposes. Do not expose a database row as a public API contract by default.
- Use strict input objects that allowlist client-writable fields. Exclude server-managed IDs, timestamps, version metadata, audit fields and authorization context unless an operation explicitly requires a particular field.
- Preserve shared enum tuples already in use, but do not introduce a generic shared-constraint framework or automatic schema synchronization. Some duplication of field limits is intentional; review the corresponding storage and contract rules when changing either.
- Prefer simple, explicit schemas and avoid abstraction solely to eliminate duplication.

## SV-005 — Layered Validation

| Layer | Responsibility |
| --- | --- |
| Frontend | Prepare form data, reuse shared contracts, show field-level feedback |
| Zod contracts / API boundary | Validate untrusted request shape, types, allowed values, range, format and pure cross-field rules |
| Domain services | Enforce permissions, record existence, current state, edit locks, versioning, historical dependencies and state-dependent business rules |
| PostgreSQL | Enforce persistent integrity through foreign keys, unique, not-null and check constraints and transactional writes |

Contracts must remain pure and must not perform database queries or side effects. The API validates requests again regardless of frontend validation. Database integrity constraints remain authoritative; pre-checks alone are not sufficient under concurrency.

For partial updates, distinguish omitted fields (unchanged) from explicit `null` (clear when allowed) and zero (a valid numeric value when permitted). Validate cross-field invariants against the merged record where stored values are relevant. The server must perform state-dependent checks in a concurrency-safe write path.

Example: the supplied rig documentation describes a trimmed 1–128 character name, optional or nullable `water_depth`, and a rule that any numeric depth (including zero) requires an offshore rig. Changing an offshore rig to onshore requires checking its stored depth even when the update omits that field. These are existing documented examples, not a complete or independently verified rig specification.

## SV-006 — Schema-first Type Inference

- Infer database types from Drizzle with `typeof rigs.$inferSelect` and `typeof rigs.$inferInsert`.
- Infer contract types from Zod with `z.infer<typeof createRigSchema>`; this represents the parsed output type.
- When transforms or coercion cause input and output types to differ, distinguish `z.input` from `z.output` explicitly at the appropriate boundary.
- Use ordinary TypeScript types or interfaces for internal structures that do not need runtime validation.
- Do not manually duplicate types already represented by a schema. Database types must not replace public contract types.

## SV-007 — Selective Numeric Precision

| Data category | Policy |
| --- | --- |
| Engineering measurements and ordinary calculations | JavaScript `number`, with field-specific precision and range rules |
| Financial amounts and other values requiring exact decimal arithmetic | Exact decimal arithmetic or another explicitly approved exact representation |
| Counts, report numbers and version numbers | Integer representation with appropriate range validation |

- Reject non-finite numeric values (`NaN`, `Infinity`, `-Infinity`). Validate integer requirements, range, scale and precision where applicable.
- Parse numeric form text deliberately. Never convert an empty field into zero accidentally.
- Validate storage limits before persistence; do not silently rely on PostgreSQL rounding. For example, `numeric(7, 2)` has a finite range and permits two decimal places. Its use for `water_depth` was described in the existing rig documentation.
- Make numeric conversions between storage, domain calculations and API contracts explicit. Do not assume a PostgreSQL `numeric` column is returned as a JavaScript number by every driver or configuration.
- Keep calculation precision distinct from display formatting. Avoid unnecessary intermediate rounding; round only at defined boundaries.
- Do not invent engineering units, physical limits, tolerances or financial rounding rules.
- Decimal libraries, wire representation for exact values, per-field SQL types, units, limits and rounding policies remain to be selected when needed. Do not install a library or create a generic numeric engine solely because of this policy.

## SV-008 — Advanced Error Architecture

The approved direction is an extensible, centralized error architecture, rather than framework-default errors or only a minimal error envelope. Introduce capabilities incrementally, as real features need them. The exact implementation and metadata below are proposed guidance, not a finalized API protocol.

### Responsibilities and boundaries

| Capability | Intended responsibility |
| --- | --- |
| Custom error hierarchy | Represent meaningful domain and infrastructure failures; avoid a separate class for every error code unless justified |
| Error registry | Define stable machine-readable codes and their public semantics; keep mappings consistent |
| Error factory | Provide focused, consistent construction where it reduces actual repetition |
| Error serialization | Normalize known failures into a browser-safe public contract |
| Localization keys | Support user-facing translation without using message text as an identifier |
| Correlation IDs | Link a public failure to internal diagnostics without exposing sensitive data |
| Recoverability metadata | Describe whether a failure requires correction, refreshed state, or another action |
| Retry policies | Distinguish safe retry from failures requiring user action or renewed confirmation |
| Error categories | Distinguish validation, authorization, conflicts, domain failures and unexpected errors |

Keep shared public error contracts and inferred types in `packages/contracts` (for example `errors/error.contract.ts`). Keep executable error classes, registry mappings, logging and Elysia error handling on the server. Keep domain error types close to their actual domain; do not create circular workspace dependencies. The API boundary owns HTTP serialization. The web app interprets stable codes and structured metadata, never message-text matching.

### Illustrative public error payload

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Invalid input",
  "category": "validation",
  "issues": [
    { "path": ["water_depth"], "message": "Water depth requires an offshore rig." }
  ],
  "correlation_id": "example-request-id",
  "message_key": "errors.validation.invalid_input"
}
```

This is an illustrative shape only. Required versus optional fields, issue codes, localization format, recoverability representation and retry semantics must be agreed before establishing a public contract. Use structured issue paths that can address nested fields and arrays. Do not leak raw Zod input values, SQL errors, stack traces, secrets or internal metadata to clients.

### HTTP and operational behavior

Preserve meaningful HTTP status codes rather than returning all errors as successful responses. Suggested mapping: 400 malformed request; 401 unauthenticated; 403 forbidden; 404 not found; 409 state conflict (including stale preview or version); 422 invalid input; 500 unexpected failure. Exact mappings, including edit locks, remain subject to API design. Log unexpected failures securely and return a sanitized public error. Known database constraint errors may be mapped to safe domain errors; unknown database errors must not be blindly exposed.

Retries must not silently repeat non-idempotent writes, restore operations or cascades. Respect atomic transactions, active edit locks and explicit preview confirmation. A stale cascade preview requires recomputation and renewed user confirmation, not automatic retry. Keep audit events distinct from diagnostic logging and follow the database design policy for failed operations.

Implement only the error capabilities required by the current feature. Do not introduce a generic error framework, localization system, retry engine, or logging dependency without a justified need and owner approval. Prefer explicit mappings and readable code that the project owner can maintain.

## Change and verification rules

- Maintain the existing persisted schema and enum labels unless an approved migration changes them. Review generated SQL before applying it to an authorized environment.
- Inspect actual workspace exports, scripts and schema definitions before relocating existing contracts. Update consumers together when a contract is moved.
- Follow `AGENTS.md`: do not create or modify tests, fixtures, mocks, snapshots, test infrastructure or testing dependencies without explicit owner authorization.
- When schema tests are explicitly requested, colocate them with the relevant contract, for example `rig.contract.test.ts` (proposed filename).
- Running existing tests, type checking, linting and build validation is allowed. Use actual repository scripts; do not claim checks were run if they were not.
- Migration generation can write files; run it only when storage changes and migration generation are within the authorized task scope. Do not apply migrations merely to validate a change.
- Apply the maintainable-senior-code skill: prefer readable, explicit and debuggable code. Explain new complexity and avoid unrelated refactoring.

## Deferred implementation details

This document fixes architectural direction, not a final database schema or public error protocol. Exact package exports, error class hierarchy and registry structure, localization mechanism, request ID generation and logging, error metadata and HTTP mappings, retry policies, numeric field limits and exact decimal implementation remain implementation decisions. Do not assume approval of a direction authorizes every proposed dependency or mechanism. Resolve the relevant details with the owner before introducing them.
