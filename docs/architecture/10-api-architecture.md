# API Architecture

Project: DMR (Daily Drilling & Mud Report)  
Status: Architecture direction approved through owner selections (API-001–009) and owner-delegated design decisions (API-010–012). Detailed implementation remains incremental.

This document defines the HTTP API boundary shared by Web and Electron. It complements `04-database-design.md` through `09-module-architecture.md`; it does not replace their domain, history, units, security, or ownership rules. It is not a complete endpoint catalogue, physical schema, or authorization to implement every capability.

Use Bun, TypeScript, Elysia, Eden, Zod, PostgreSQL and Drizzle within the existing feature-based modular monolith. Follow `AGENTS.md` and the maintainable-senior-code skill. Inspect the actual repository and installed versions before implementing framework-specific code.

## Decision log

| ID | Decision | Status |
| --- | --- | --- |
| API-001 | REST + Explicit Domain Actions | Owner selected C |
| API-002 | Context-aware Shallow Nesting | Owner selected C |
| API-003 | Selective Response Envelopes | Owner selected C |
| API-004 | Boundary Validation + Domain-owned Validation | Owner selected C |
| API-005 | Registry-driven Typed Errors + Progressive Hierarchy | Owner selected C |
| API-006 | Composable Middleware + Explicit Typed Context | Owner selected C |
| API-007 | Explicit Contract-first API | Owner selected B |
| API-008 | Standard Query Conventions + Domain-specific Queries | Owner selected C |
| API-009 | Explicit Temporal Query Modes | Owner selected C |
| API-010 | Domain-owned Mutations + Explicit Atomic Transactions | Delegated decision |
| API-011 | Pessimistic Locking + Version Checks + Selective Idempotency | Delegated decision |
| API-012 | Secure Defaults + Progressive Operational Policies | Delegated decision |

## API-001 — REST + Explicit Domain Actions

- Use resource-oriented REST for ordinary CRUD and explicit domain action endpoints for calculations, restores, cascade previews and execution, and report operations that are not naturally CRUD.
- Respect HTTP semantics. GET is read-only; do not use GET to acquire locks, perform restores or save business data. POST may represent an operation without creating a resource. PATCH represents partial updates. DELETE follows the domain's approved soft-delete rules.
- Do not invent artificial resources merely to make domain actions look like CRUD.
- Calculation, report preview and export operations do not automatically persist engineering data or create new business versions. Explicit saved operations follow the relevant domain and history policies.
- HTTP endpoints call the owning module's operations; internal communication remains direct TypeScript calls and controlled queries, not HTTP requests between modules.

## API-002 — Context-aware Shallow Nesting

- Application endpoints use `/api/v1`. Nest collections under a parent when the context is meaningful; address individual resources directly where their identity is sufficient. Validate all actual parent relationships and permissions server-side.
- Derive organization scope from the authenticated session for protected operations. Never trust a client-supplied tenant ID as authorization.
- Keep compatible changes within the major version. Introduce a new major API version only when a breaking contract change justifies it and the owner approves. Do not build a version manager or parallel versions speculatively. Consider deployed desktop clients before breaking compatibility.

| Concern | Convention |
| --- | --- |
| Resource paths | Plural kebab-case |
| Domain action paths | kebab-case |
| Path and query parameters | snake_case |
| JSON fields | snake_case |
| TypeScript functions and local variables | camelCase |
| TypeScript types | PascalCase |
| Constants | UPPER_SNAKE_CASE |
| Trailing slash | No trailing slash in canonical paths |

Illustrative endpoints (not a finalized catalogue):

```http
GET    /api/v1/projects
GET    /api/v1/projects/:project_id/wells
GET    /api/v1/wells/:well_id/mud-tests
POST   /api/v1/wells/:well_id/mud-tests
GET    /api/v1/mud-tests/:mud_test_id
PATCH  /api/v1/mud-tests/:mud_test_id
DELETE /api/v1/mud-tests/:mud_test_id
POST   /api/v1/wells/:well_id/hydraulics/calculate
POST   /api/v1/mud-tests/:mud_test_id/restore
POST   /api/v1/mud-tests/:mud_test_id/cascade/preview
POST   /api/v1/mud-tests/:mud_test_id/cascade/apply
```

A shallow resource path must not weaken tenant/project isolation. Do not infer the final nesting of mud systems, equipment or other features from these examples.

## API-003 — Selective Response Envelopes

Use explicit endpoint contracts rather than a universal `success/data/error/meta` wrapper.

| Response type | Convention |
| --- | --- |
| Single resource | Direct public resource object |
| Small bounded collection | Direct array where appropriate |
| Paginated collection | Data and pagination metadata |
| Domain action | Operation-specific typed result, including applicable warnings or metadata |
| Failure | Standard error contract and meaningful non-2xx HTTP status |
| File output | Correct media type, binary body or stream; safe download metadata |
| Successful empty result | HTTP 204 with no body |

Requests use JSON for ordinary writes, query parameters for reads, and multipart only for applicable uploads. Do not rely on a GET request body. Preserve omitted, explicit `null`, and numeric zero as distinct values. An omitted PATCH field leaves the stored value unchanged; `null` clears it only when allowed; zero is a real measurement. Validate the final merged resource state. Reject unknown or protected write fields instead of mass-assigning request data.

| HTTP status | Intended use |
| --- | --- |
| 200 | Successful read, update or action with a result |
| 201 | Resource creation; Location when applicable |
| 204 | Successful action with no body |
| 400 | Malformed request or invalid request syntax |
| 401 | Missing or invalid authentication |
| 403 | Authenticated but forbidden operation |
| 404 | Missing or intentionally undisclosed resource |
| 409 | State, lock, version or cascade conflict |
| 413 | Request exceeds allowed size |
| 415 | Unsupported request media type |
| 422 | Well-formed request with invalid input or domain semantics |
| 429 | Rate limit exceeded |
| 500 | Unexpected internal error |
| 503 | Temporary service unavailability |

These are shared semantic conventions, not an exhaustive status list. Never return HTTP 200 to disguise an error. Apply consistent 403/404 disclosure rules; do not reveal another tenant's record existence.

## API-004 — Boundary Validation + Domain-owned Validation

| Layer | Responsibility |
| --- | --- |
| Client | Immediate input feedback; not authoritative |
| API boundary | Zod validation of body, params and query; content and shape checks |
| Authentication / authorization | Valid session, tenant scope, actual resource ownership and operation permission |
| Owning module | Business invariants, effective date rules, final merged state, measurement validity |
| Transaction | Recheck mutable state, versions, locks, permissions and dependencies as applicable |
| PostgreSQL | Referential integrity, uniqueness, nullability and applicable CHECK constraints |

- Reject invalid requests before unnecessary downstream work. Multiple field issues may be returned from one validation stage.
- Keep domain rules effective for direct internal module calls as well as HTTP requests. Do not move all business checks into route handlers or create a universal validation engine.
- Do not silently correct invalid values, substitute zero for missing engineering data, or infer unapproved defaults.
- Follow UM-001 and SV-007: validate finite values, unit compatibility and approved field-specific ranges/precision; derive canonical measurements server-side and persist original/canonical representations together. Exact decimal handling remains field-specific.
- Validate state-dependent rules again against the actual state used by a mutation; a successful earlier check alone is not protection against concurrent changes.

## API-005 — Registry-driven Typed Errors + Progressive Hierarchy

Extend SV-008 with a shared public error contract, stable registry of machine-readable codes, focused typed factory, limited class hierarchy, and global Elysia error handler. Keep public schemas and inferred types in `packages/contracts`; executable error mapping, classes, logging and serialization are server-side. Domain modules own the conditions under which errors occur.

Initial foundation: base error representation, registry, typed creation, safe global serialization, request correlation and basic diagnostics. Add specialized classes, typed details, localization and recovery metadata as needed by real domain features. Do not create a class per code or a new error framework. Localization infrastructure and advanced retry policies are progressive, not prerequisites for every feature.

Example public failure (illustrative field names; final schema to be defined before use):

```json
{
  "code": "VERSION_CONFLICT",
  "category": "concurrency",
  "message": "The resource has been modified.",
  "message_key": "errors.version_conflict",
  "request_id": "example-request-id",
  "details": { "expected_version": 3, "current_version": 4 },
  "recoverable": true,
  "recovery": "refresh"
}
```

| Example code | Status | Expected client handling |
| --- | --- | --- |
| INVALID_INPUT | 422 | Correct input; use structured field issues |
| SESSION_EXPIRED | 401 | Reauthenticate; do not blindly replay a write |
| PERMISSION_DENIED | 403 | Stop operation |
| RESOURCE_NOT_FOUND | 404 | Treat as unavailable |
| VERSION_CONFLICT | 409 | Refresh and review changed data |
| RESOURCE_LOCKED | 409 | Respect lock; retry acquisition only when appropriate |
| CASCADE_PREVIEW_STALE | 409 | Recompute preview and require new confirmation |
| MISSING_CALCULATION_INPUT | 422 | Identify missing required engineering inputs |
| RATE_LIMIT_EXCEEDED | 429 | Respect applicable Retry-After guidance |
| INTERNAL_ERROR | 500 | Safe message and request reference |
| SERVICE_UNAVAILABLE | 503 | Retry only where safe |

Codes in the table are examples of the agreed semantics, not an approved exhaustive registry. Provide structured issue paths for nested objects/arrays. Frontend behavior uses stable codes and structured metadata, never parsed message strings. Recoverable does not mean automatically retryable.

Normalize known framework and persistence failures safely. Do not expose stack traces, raw SQL, database errors, passwords, hashes, session credentials, authorization codes or unauthorized resource details. Log sanitized diagnostics using a server-generated or trusted and validated correlation ID. Keep diagnostic logs distinct from DB-011 and AUTH-011 audit records.

## API-006 — Composable Middleware + Explicit Typed Context

- Compose small, focused API middleware/plugins for request correlation, authentication, tenant resolution, validation, authorization, error handling and operational controls. Use the existing Elysia capabilities; no separate middleware framework.
- Protected by default: explicitly identify public endpoints. Login and necessary approved desktop exchange endpoints have their own security requirements.
- Context is request-scoped and typed. Resolve only what the operation requires. Pass trusted context explicitly into services; do not depend on global mutable context, raw HTTP requests or Elysia-specific context within domain logic.
- Separate request metadata, authenticated identity, authorized project scope and well scope where useful. These are responsibilities, not mandatory classes or four objects for every request.
- Resolve resource ownership through scoped queries before granting access; validate client-supplied identifiers. Evaluate effective permissions on the server under AUTH-005–010. Never accept role or organization claims directly from the client.
- An authenticated session is not an authorization grant. Reflect assignment/permission revocation in subsequent requests. Internal service calls and shared reads must preserve the same authorization boundaries.
- Open a transaction only for operations requiring it, not for the lifetime of every request. Do not put database clients, every service, and unrelated settings into a god context. No DI container or ambient service locator.

Conceptual flow: request metadata -> applicable authentication and input validation -> scoped resource resolution and authorization -> route -> owner operation -> persistence or calculation -> explicit response. Actual Elysia hook ordering must be verified against the installed framework and must not expose protected data before authorization.

## API-007 — Explicit Contract-first API

Every public JSON application endpoint has explicit Zod contracts for applicable request inputs and response payloads, including its documented error responses. Binary and 204 responses use appropriate explicit non-JSON contracts. Public shapes are independent of database tables and internal service return values.

| Type / contract | Authoritative source |
| --- | --- |
| Public request, query, path, response and error schemas | `packages/contracts` |
| Public TypeScript payload types | Inferred from Zod |
| Typed HTTP client | Elysia App type consumed by Eden |
| DB insert/select types | Drizzle schema inference in `packages/db` |
| Calculation and measurement types | `packages/calculations` and `packages/units` |
| Internal domain / UI types | Their respective owners |

- Enforce request schemas at runtime. Validate public JSON response payloads at the API boundary using their declared schemas, with explicit public projections; ensure serialization cannot expose extra internal fields. Select the framework integration after inspecting installed versions and verify it actually enforces the declared contracts.
- Keep contracts browser-safe and independent of DB, server runtime, React and Elysia internals per SV-001/004. Frontend may import the API App type only for Eden, never API runtime or `packages/db`.
- Use the existing entity-based file conventions (SV-003). Infer types instead of duplicating them manually. Do not generate contracts from database schemas, return raw database entities, or use unsafe assertions/`any` to bypass validation.
- Do not introduce DTO classes, a custom mapping framework, code generation or a parallel handwritten API client. A simple explicit projection is sufficient where needed.

## API-008 — Standard Query Conventions + Domain-specific Queries

Share query conventions, not a universal query language. Each endpoint explicitly declares supported filters, search and sorting fields in its contract; use bounded, parameterized, tenant-scoped queries in `packages/db`.

- Offset-based pagination is the default for paginated collections. Use `page` (1-based), `page_size` and metadata `page`, `page_size`, `total_items`, `total_pages` with a `data` array. Suggested initial values: 25 items by default, maximum 100; these limits were examples, not fixed owner-approved numerical settings. Establish actual limits before exposing endpoints.
- Use deterministic ordering with a unique tie-breaker. Offset pagination can shift under concurrent changes; do not imply cross-request snapshot consistency. Consider cursor pagination only for a demonstrated need and a compatible explicit contract.
- Use `sort_by` and `sort_order` (`asc`/`desc`) when sorting is supported, with explicit allowed fields; use `search` when needed. Define date filters and inclusive/exclusive boundaries per domain. Reject unsupported operators and fields.
- Perform large-set filtering, sorting, aggregation and pagination in PostgreSQL. Small, intrinsically bounded collections may be unpaginated. Counts and aggregate metadata must use the same authorized scope and filters as the results; ensure consistency where required by the endpoint.
- Use PostgreSQL search capabilities first. No separate search service, generic aggregation engine, arbitrary `fields`/`include`/`expand` or raw column selection by the client.
- Inventory daily/monthly/Hole Section/whole-Well analytics use the authoritative consumption data (DM-010.1/2), not separately editable totals. Apply relevant unit and temporal rules before comparing or aggregating measurements.
- Shared query helpers must not bypass module ownership, historical resolution or security. TanStack Query owns client-side server-state caching; caching details belong to frontend architecture.

## API-009 — Explicit Temporal Query Modes

Distinguish operational date, recorded timestamp, effective time where supported, stable entity identity, version identity and immutable snapshot. The mode determines the semantics; an operational-date query does not mean the data as known on that date.

| Mode | Behavior |
| --- | --- |
| Latest state | Latest authorized active state for ordinary resource reads |
| Operational date | Resolve applicable data for the requested operational day using domain policy |
| Version history | Explicit listing, comparison and read of historical versions |
| Recorded as-of | Reconstruct the applicable recorded state at a specified time for supported historical resources |
| Snapshot | Read the exact recorded document data, source version references and values |

Example requests (not final endpoint names):

```http
GET /api/v1/mud-tests/:mud_test_id
GET /api/v1/wells/:well_id/mud-tests?operational_date=2026-12-10
GET /api/v1/mud-tests/:mud_test_id/versions
GET /api/v1/mud-tests/:mud_test_id/versions/:version
GET /api/v1/mud-tests/:mud_test_id?recorded_as_of=2026-12-10T12:00:00Z
```

- Use `YYYY-MM-DD` for operational dates and ISO 8601 UTC for recorded timestamps. Do not derive the operational reporting day solely from UTC. Define the operational-day cutoff and timezone in domain design.
- Support as-of/history behavior according to DB-002/003; expose advanced temporal parameters selectively rather than implementing a generic temporal query engine. Define supported modes and reject ambiguous or incompatible combinations. Selective effective-time modeling does not remove required recorded history of versioned records.
- Daily report resolution is `exact_date` unless the owner explicitly approved `last_valid_state` for that specific information. The approved pump operational-state exception does not extend to daily pump measurements or unrelated data. Never use future effective state, invent daily records or fill missing data with zero. Client parameters cannot override these policies.
- Include requested/source date, source version and resolution metadata where necessary to trace carry-forward data. Exact field names are illustrative until the applicable contract is defined.
- Live calculations resolve applicable current inputs dynamically under DM-011. Historical reproduction uses saved version references, values and unit snapshots; it is not a live recalculation of old information. Read/preview/alternate display operations do not create business versions.
- Historical records are read-only; restore creates a new version. Normal queries exclude soft-deleted records. Authorized historical access must preserve deletion semantics as of the selected time. Finalized recap snapshots stay immutable; daily reports remain editable according to DB-007. No recap regeneration or project finalization workflow is introduced here.
- Historical endpoints, report exports and derived outputs require the same authorization and tenant scope as current reads. Derived-output permission policy remains open; fail closed rather than leak source data.

## API-010 — Domain-owned Mutations + Explicit Atomic Transactions

Delegated decision: explicit service-level orchestration with one transaction per atomic business operation, using approved shared persistence and versioning infrastructure. Do not introduce a generic command bus, unit-of-work framework, event sourcing or distributed transaction coordinator.

- Route handlers validate and map the HTTP contract, then invoke the owning service. That service owns the business mutation, authorization, domain invariants and required transaction boundary. A cross-module operation has one explicit orchestrator that calls authorized owner operations; it does not write other modules' tables directly.
- Reuse the same database transaction handle across participating owner operations and shared queries. A nested service must not independently commit part of an atomic operation. `packages/db` owns persistence, lock primitives and centralized TypeScript versioning; it does not own application workflows.
- Within the write transaction, resolve or recheck the necessary scoped state, relevant authorization, expected version, active edit lock, business invariants and temporal dependencies. Use suitable database locking or conditional writes to protect checks from races. A previous read or preview is not sufficient. Exact PostgreSQL isolation and lock ordering must be defined for the operation; keep transactions short.
- Merge PATCH fields, validate final state and normalize measurements using the approved units/precision rules. Persist changed data, complete logical versions, required source references/snapshots and successful mutation-related audit entries atomically. Preserve original values and units. No-op saves and failures do not produce committed business versions.
- Soft delete and restore use the same domain ownership and versioning path. Historical versions cannot be overwritten. Restore an older state as a new authorized version, subject to current rules and locks. Do not automatically finalize daily reports or modify an immutable recap.
- Pure calculations and previews are non-mutating business operations. Use a consistent input view where required; a saved result captures the actual source versions and values, not an unrelated later read. Keep file rendering and unrelated external I/O outside long-lived write transactions.
- Roll back the complete business operation on any required failure. Record relevant failed/security audit events independently when required by DB-011/AUTH-011. Do not log every read as a new audit event.

### User-controlled cascade protocol

1. Resolve the proposed historical change and actual direct/indirect affected records without business writes or reserving all dependent edit locks. Return a preview of affected records, before/after values and a server-verifiable preview reference or equivalent confirmation binding.
2. The user chooses source-only or confirms the specific cascade impact. Source-only leaves dependent saved records unchanged. Cancelling commits nothing. Do not silently infer propagation scope.
3. For cascade execution, bind confirmation to the actual proposed source change, affected set, versions and relevant inputs. Recheck session, tenant scope, operation permissions, preview validity and dependency set. Acquire only required locks; if any required record is locked by another session, block the whole operation.
4. Revalidate under appropriate transactional protection. If any relevant state or impact changed, return a conflict and require a refreshed preview and new explicit confirmation; do not automatically apply a different plan.
5. Save source and all confirmed changed dependents through their owner operations in one transaction. Create required logical versions and audit entries. If any step fails, roll back everything. Release cascade-specific locks on success or failure without releasing unrelated user locks.

The preview binding mechanism, dependency definitions, physical version layout, lease parameters and exact response payloads remain open. No undo cascade, recap regeneration or discrepancy-resolution subsystem is authorized by this protocol.

## API-011 — Pessimistic Locking + Version Checks + Selective Idempotency

Delegated decision: maintain DB-008 pessimistic edit locks and expected-version checks as the primary concurrency policy. Add duplicate-request protection only to operations where repeated execution can cause material harm; no global idempotency framework.

### Editing and concurrent changes

- Human-duration edit leases are application-level, not open PostgreSQL transactions. Only one editing session may hold an active lock for a lock-protected business record; other authorized users may view it.
- Acquire, renew and release through authorized explicit operations. Bind the lock to the resource and editing session; verify current ownership, expiry and expected version in the write transaction. An expired or replaced lock cannot authorize a stale write. Renewal and release must not affect a successor's lock.
- Include the expected version in applicable mutation contracts. A lock alone is insufficient; enforce the version check and lock validation atomically with the write. A no-op is still subject to applicable authorization and concurrency rules.
- Use HTTP 409 with distinct stable codes for lock conflicts, version conflicts and stale previews. The client must refresh/review or acquire a valid lock before retrying. Do not silently overwrite or merge conflicting edits. Cascade lock behavior follows API-010 and DB-013.4.
- Coordinate session revocation and lock cleanup safely; exact lease duration, heartbeat, token representation and cleanup policy require implementation design. Do not add a separate lock service or Redis for this purpose.

### Duplicate requests and retry policy

- Design safe reads and non-mutating calculations so repeating them does not create business versions. Their results may change with live inputs; do not promise identical results across different states.
- Prevent accidental duplicate submission in the client, but enforce business uniqueness and transactional invariants on the server. Client-side button disabling is not an idempotency guarantee.
- For high-impact create/action endpoints with genuine duplicate-execution risk (for example material movements, restore or cascade execution), evaluate explicit idempotency support before exposing unsafe retries. For selected endpoints, accept a client operation key (conventional `Idempotency-Key` header), scoped to the authenticated actor, organization and operation/resource. Bind it to the normalized request and applicable confirmation; reject reuse with different input.
- If implemented, ensure concurrent duplicates cannot both commit; persist the operation identity and outcome atomically with the business mutation where necessary. Replays must first satisfy current authentication and authorization, and return a safe prior outcome without producing another version or repeating side effects. An in-progress duplicate must not launch a second execution. Do not store secrets or cross-tenant response payloads in the mechanism. Exact supported endpoints, key lifetime and storage/replay contract must be specified per need; do not implement a global registry speculatively.
- An unknown outcome after a timeout is not proof of failure. For non-idempotent operations, resolve the outcome or refresh and review before resubmitting. Never automatically retry a stale cascade confirmation, version conflict, lost lock or authorization failure. Bounded retries for safe reads may be configured at the client; respect rate limits and do not retry permanent validation errors. Transaction retries, if necessary, must preserve the original authorized intent and revalidate all relevant state; never silently apply a changed cascade plan.

## API-012 — Secure Defaults + Progressive Operational Policies

Delegated decision: essential security is required for every implemented endpoint; add operational complexity only when workload, threat model and deployment justify it. Reuse existing Elysia, Bun, nginx and PostgreSQL capabilities. No new security, cache, queue or observability dependency is authorized by this document.

| Area | Required policy |
| --- | --- |
| Authentication | Validate PostgreSQL-backed opaque sessions on every protected request; limit public registration to new organizations and their primary administrator per AUTH-002. No JWT replacement or unapproved recovery workflow |
| Authorization | Deny by default. Verify tenant ownership and require either organization administrator status or project assignment with the effective permission under AUTH-005 and AUTH-006. Only the primary administrator may grant or revoke administrator status for other users in the same organization. Reject client-supplied scope bypasses. |
| Web credentials | Secure, HttpOnly cookies with appropriate SameSite/domain/path settings; CSRF protection for cookie-authenticated state-changing requests, including relevant auth flows |
| Desktop credentials | Follow AUTH-008 external-browser, short-lived one-time code flow and secure credential boundary; do not expose reusable credentials in callback URLs or renderer storage |
| Transport | HTTPS for production, including API and login; secure proxy trust and forwarding configuration; no disabling certificate validation |
| CORS | Prefer same-origin web requests via nginx; explicitly allow only required origins/methods/headers when cross-origin access is needed; no wildcard credentialed access or reflected arbitrary origins |
| Input limits | Bound request body, multipart, query/pagination and expensive operation inputs; validate media types and file metadata/content where applicable |
| Rate limiting | Protect authentication and abuse-prone/expensive endpoints with bounded, deployment-appropriate limits; 429 and Retry-After when appropriate |
| Secrets | Server-only environment/configuration; never ship DB credentials or server secrets in frontend builds, public errors or logs |
| SQL and output | Parameterized queries, explicit projections, safe file names/headers and sanitized errors; do not trust user input as executable query fragments |
| Diagnostics | Correlated, sanitized request/error logs; avoid raw bodies, cookies, credentials and confidential engineering payloads by default |
| Health | Minimal liveness/readiness information where required by deployment; no public environment, schema, stack or tenant detail |

- CORS is not authentication or CSRF protection. Do not rely on SameSite alone as the complete CSRF control. Choose and review the concrete session/CSRF scheme before enabling affected endpoints. Do not weaken origin or Electron protections merely to make desktop integration work.
- Configure limits and timeouts at the appropriate application/proxy boundaries, including expensive calculations and file responses. Bound work before executing; client cancellation or timeout does not imply a mutation rolled back. Do not silently retry non-idempotent operations.
- Rate-limit sign-in attempts using appropriate account and network signals without creating account enumeration or trivial lockout abuse. Exact thresholds, storage and trusted proxy/IP handling depend on deployment. Do not pretend per-process counters are globally enforced across replicas.
- Apply suitable HTTP security headers and cache policy, especially no shared caching of authenticated or sensitive responses. Keep client/server caches scoped to authorized identities; revoked access must not be bypassed by stale server-side permission data.
- Preserve the limited authentication audit catalogue in AUTH-011 and selective business audit in DB-011. Diagnostic logging is separate, not authorization for a full security audit subsystem. Retention and log access require explicit policy.
- Start with necessary production safeguards and lightweight operational checks; defer distributed throttling, external monitoring infrastructure, background processing and other advanced operational capabilities until justified and approved. Do not defer essential session, authorization, CSRF, tenant isolation or concurrency protections for affected features.

## Implementation acceptance criteria

These are review criteria for future authorized slices, not instructions to create tests or code.

| Scenario | Expected behavior |
| --- | --- |
| Client requests another organization's record through a shallow URL | Denied without leaking protected existence or data |
| Invalid request or unauthorized operation | Safe typed error with correct HTTP status; no business write |
| A service is called by another module | Owner's authorization, validation and mutation rules still apply |
| PATCH omits a field, sends null or sends zero | Distinct approved semantics preserved |
| Database entity contains internal fields | Public response exposes only declared fields |
| Query asks for arbitrary sort/filter columns | Reject unsupported input; retain scope and bounds |
| Daily information is missing | Empty result unless the specific owner-approved carry-forward exception applies |
| Historical version is read after a later correction | Recorded data and source references remain reproducible |
| Display units change or PDF is previewed | No new report version or mutation of historical data |
| No-op or failed save | No committed business version |
| Lock is expired or expected version is stale | Reject the mutation; do not overwrite newer state |
| Cascade preview is stale or dependent record is locked | No partial save; refreshed confirmation or lock resolution required |
| Selected idempotent write is submitted twice | At most one committed business effect for the same authorized operation key |
| Finalized recap source report is edited | Existing recap snapshot unchanged |
| Session is revoked or project assignment removed | Subsequent protected access denied as applicable |
| Unexpected database error | Safe error response and sanitized correlated diagnostics |

## Open decisions and implementation scope

- Final endpoint catalogue, IDs, Zod schema shapes, framework integration, public error code/metadata catalogue (including final correlation field naming), and API deprecation/desktop compatibility support window.
- Pagination numerical defaults and limits, precise filter/date semantics, search indexing and historical query coverage, representation and cutoff/timezone rules.
- Exact transaction and lock interfaces, isolation strategy, lease/heartbeat settings, physical version storage, audit event catalogue and cascade dependency discovery/preview binding. Preserve all previously deferred DB decisions.
- Idempotency endpoint selection, key format/retention, storage and authorized outcome/replay contract; actual client retry policy belongs in frontend design.
- Authentication lifecycle/recovery (deferred AUTH-009), primary administrator succession, derived/aggregate permissions, session policy, CSRF mechanism, secure desktop callback/exchange/IPC and credential handling.
- Deployment-specific origin allowlists, TLS/proxy configuration, request limits, rate-limit thresholds/storage, timeouts, health endpoint exposure, logging and retention. No exact numerical security settings were chosen in this document.
- Calculation, report, export and module-specific business rules, actual repository structure and installed library versions. The existing folder-structure document was not available for review.

Use the minimum foundation needed for each dependency-aware vertical slice (MOD-010). Review the affected architecture and domain documents before implementation. Do not implement speculative infrastructure, packages, dependencies, schemas, migrations or new domain behavior merely because a future need is described here. Raise material unresolved requirements with the owner.

The owner's testing policy remains mandatory: do not create, generate, modify or delete tests, fixtures, mocks, snapshots, test configuration, test infrastructure or testing dependencies without explicit authorization. Do not use TDD by default. Existing typecheck, lint, build and test commands may be run when relevant; report actual results and unverified behavior honestly. This document does not authorize implementation or test creation.
