# Module Architecture and Boundaries

Project: DMR (Daily Drilling & Mud Report)  
Status: Architecture decisions approved by the project owner; detailed module design and implementation remain incremental.

This document defines the application module architecture, approved capability catalogue, ownership boundaries, communication model, and development strategy. It is not a physical database schema, a final module-to-folder mapping, or authorization to implement the entire catalogue at once.

Follow `AGENTS.md` and the relevant approved architecture documents, especially database design, schema and validation, unit system, domain model, and authentication and authorization. Resolve material gaps with the owner before adopting new policies.

## Decision log

| ID | Decision | Status |
| --- | --- | --- |
| MOD-001 | Feature-based Modular Monolith | Confirmed |
| MOD-002 | Module Catalogue — 28 Capabilities | Confirmed |
| MOD-003 | Selective Domain Modules | Confirmed |
| MOD-004 | Exclusive Write Ownership + Controlled Shared Reads | Confirmed |
| MOD-005 | Direct Synchronous Communication | Confirmed |
| MOD-006 | Explicit Module Boundaries + Public Interfaces | Confirmed |
| MOD-007 | Local-first + Responsibility-based Sharing | Confirmed |
| MOD-008 | Progressive Module Structure | Confirmed |
| MOD-009 | Always Available Modules | Confirmed |
| MOD-010 | Minimal Foundation + Dependency-aware Vertical Slices | Confirmed |

## MOD-001 — Feature-based Modular Monolith

- Keep a single central Elysia API application and shared PostgreSQL persistence.
- Organize API code around domain features and their responsibilities, rather than global collections of routes, services and validators.
- Each module owns its domain behavior and relevant data lifecycle. Use the approved shared workspaces for their designated responsibilities.
- Do not create a workspace, microservice, independent deployment, or remote API for every module. A logical module does not require a separate package or database.
- Authentication and authorization remain API-owned (AUTH-012). Web and Electron use the same backend authority.

Illustrative topology (not a final folder layout):

```text
Web / Electron
    -> Elysia API
         -> Core, engineering, calculation and reporting features
         -> Approved shared packages
              -> PostgreSQL (through packages/db)
```

## MOD-002 — Module Catalogue

The owner approved all 28 capabilities listed below. Categories describe responsibilities; they do not prescribe folder names, dependency layers, or a one-to-one mapping between capabilities and modules.

| Category | Approved capability |
| --- | --- |
| Core | Organizations |
| Core | Projects |
| Core | Wells |
| Core | Wellbores |
| Core | Rigs |
| Engineering | Well Geometry |
| Engineering | Drilling Operations |
| Engineering | Mud Systems |
| Engineering | Mud Properties / Mud Tests |
| Engineering | Inventory & Material Consumption |
| Engineering | Mud Pumps |
| Engineering | Drill String / BHA |
| Engineering | Fluid Losses |
| Engineering | Mud Tanks / Pits |
| Engineering | Solids Control |
| Engineering | Directional Survey |
| Engineering | Drilling Parameters |
| Engineering | Formation / Lithology |
| Calculations | Hydraulics |
| Calculations | Mud Engineering Calculators |
| Calculations | Hole Cleaning |
| Calculations | Surge & Swab |
| Calculations | Volume & Capacity Calculations |
| Calculations | Pressure Calculations |
| Reporting | Daily Report |
| Reporting | Recap |
| Reporting | PDF / Export |
| Reporting | Analytics & Statistics |

Catalogue totals: Core (5), Engineering (13), Calculations (6), Reporting (4).

Authentication, authorization, validation, units, versioning and locking are supporting capabilities with responsibilities defined in the existing architecture documents. They are not additional entries in the approved 28-capability catalogue.

Catalogue inclusion establishes product scope, not implementation readiness, a requirement for a dedicated table or service, or approval of domain-specific formulas and workflows. Additional capabilities require owner approval.

## MOD-003 — Selective Domain Modules

- Determine module boundaries by cohesive responsibility, authoritative data ownership, business invariants and actual operational needs.
- Group closely related capabilities as submodules when that improves cohesion. Keep independent domain responsibilities separate.
- Do not force all 28 capabilities into 28 separate modules or collapse unrelated responsibilities into a few oversized modules.
- Pure engineering formulas belong in `packages/calculations`. Application-level calculation orchestration may belong to a domain module where needed; it resolves inputs, applies permissions and coordinates saved results according to approved rules.
- Reporting, analytics and export may consume other modules' data without acquiring ownership of those source records.

For example, Mud Systems and Mud Tests could be submodules of a cohesive mud-management feature; Hydraulics could have an API orchestration feature and pure formulas in `packages/calculations`. These are examples, not approved module groupings or storage designs. Confirm exact ownership and granularity during detailed module design.

## MOD-004 — Exclusive Write Ownership + Controlled Shared Reads

Every business record has one authoritative domain owner. A shared physical database does not imply shared write ownership.

| Operation | Rule |
| --- | --- |
| Owner mutation | Use the owning module's authorized business operation and the approved persistence infrastructure. |
| Cross-module mutation | Request the owning module's public operation; never bypass it by writing directly to its tables. |
| Cross-module read | Use an approved public module operation or a controlled read-only query in `packages/db`. |
| Multi-module aggregation | Controlled joins and projections are allowed for calculations, reports and analytics. |
| Historical reads and writes | Respect recorded versions, snapshots, restoration and user-controlled cascade rules. |

- Preserve domain validation, authorization, tenant and project isolation, locking, audit and versioning requirements for all applicable operations.
- Query paths must enforce the server-validated organization and project context. Shared reads must not expose unauthorized module data, including through calculated results, aggregates or exports. The precise permission policy for derived and aggregated output remains an open authorization decision.
- A raw table, ORM schema or exported database client is not permission to bypass the data owner's mutation rules.
- Shared queries may retrieve or project authoritative information. Do not duplicate domain rules, create competing editable sources of truth, or turn the persistence package into an application orchestrator.
- Resolve information using the applicable well, operational date and approved temporal policy. Do not silently substitute prior-day records or zero for missing information.
- Cross-module cascades must use authorized owner operations, with confirmed impact, scoped locks and atomic execution under DB-013 and its approved sub-decisions. Shared transaction participation must not result in independently committed partial writes.

Daily Report owns report-management data and assembles module data; it does not own engineering source records. Recap snapshots and historical report versions must retain their approved historical semantics. The detailed owner of each entity and public query contract is established during module design, not by the illustrative catalogue.

## MOD-005 — Direct Synchronous Communication

- Use direct in-process TypeScript calls to public module operations and approved shared queries.
- Request/response execution is the default communication model. Asynchronous I/O using `async/await` is fully compatible with direct communication.
- Keep control flow, errors and transaction boundaries explicit. Do not introduce internal HTTP requests between modules solely to simulate services.
- Coordinate multi-module business operations explicitly and preserve the applicable atomic transaction requirements.
- No event bus, message broker, or event-driven inter-module architecture is approved. A future event or background-processing mechanism requires a demonstrated need and a separate owner decision.

Illustrative flow: a Hydraulics operation resolves permitted geometry, mud properties, pump and drill-string inputs for the relevant operational context, then passes those inputs to pure calculation functions. The consumer must not invent missing input values or mutate the source modules merely to calculate a result.

## MOD-006 — Explicit Module Boundaries + Public Interfaces

- Expose only intentional, supported module operations through a small public TypeScript entry point, conventionally `index.ts` where required.
- Other modules must not import private helpers, internal validation or implementation files. Controlled shared database reads remain permitted under MOD-004.
- A public module interface is an in-process contract, not an instruction to create a new public HTTP endpoint, interface type, class or adapter for every function.
- Dependencies follow actual domain requirements. Do not impose a universal hierarchy based solely on the four catalogue categories.
- Avoid circular dependencies, including cycles introduced by aggregation or shared code. Resolve cycles by clarifying responsibility and the direction of orchestration, not by introducing an unapproved framework.
- Shared packages must not import runtime application modules. Preserve the previously approved browser-safe, server-only and type-only boundaries, including the approved type-only API contract usage where applicable.

Illustrative imports (names are not final):

```ts
// Allowed: intentional public module export
import { getMudProperties } from "../mud-properties";

// Not allowed: another module's internal implementation
import { internalHelper } from "../mud-properties/mud-properties.helpers";
```

The exact mechanism for automated import-boundary enforcement is not approved by this decision. Do not install tooling or create test infrastructure merely to enforce it.

## MOD-007 — Local-first + Responsibility-based Sharing

Keep domain logic with its owner. Extract reusable logic only when a concrete requirement and the appropriate responsibility boundary justify it.

| Location | Responsibility |
| --- | --- |
| Owning module | Domain-specific business rules, local helpers, validation and orchestration |
| Application-local shared code | Genuinely shared application concerns such as request context and middleware |
| `packages/db` | Server-only persistence, controlled queries, shared versioning and locking infrastructure |
| `packages/contracts` | Browser-safe shared validation contracts and public types |
| `packages/calculations` | Pure engineering formulas |
| `packages/units` | Unit definitions, conversion, precision and approved unit preference logic |
| `packages/constants` | Shared constants and static permission identifiers |
| `packages/ui` | Reusable presentation components |
| `packages/config` | Shared configuration within approved boundaries |

- Similar-looking code is not by itself a reason to create a shared abstraction.
- Maintain a single authoritative implementation of each business rule or engineering formula. A rule can remain inside its domain owner and be reused through its public interface.
- Avoid catch-all utility packages and shared directories with unrelated responsibilities.
- Prefer existing workspaces. New packages, dependencies or architectural layers require owner approval.

## MOD-008 — Progressive Module Structure

Start each module with the simplest sufficient structure; add files or subfolders when actual complexity warrants them. Keep architectural contracts and naming conventions consistent, not the number of files or layers.

| Concern | Conventional location when needed |
| --- | --- |
| Public module exports | `index.ts` |
| HTTP routing | `<module>.routes.ts` |
| Business operations | `<module>.service.ts` |
| Local domain rules, helpers or subfeatures | Cohesive module-local files or folders |
| Persistence, contracts, formulas and units | Existing responsible packages, not duplicate local infrastructure |

Illustrative simple module:

```text
modules/
  rigs/
    index.ts
    rigs.routes.ts
    rigs.service.ts
```

A more complex feature may split services and related domain rules into cohesive subfolders. The exact names and layout must follow the actual repository and approved folder conventions.

Do not create empty scaffolding, mandatory repository/controller/adapter layers, or files without a real responsibility. Do not impose arbitrary file-size or function-count limits. Preserve clear HTTP, business logic and persistence boundaries even when the structure is small.

## MOD-009 — Always Available Modules

- All implemented modules are available to all applicable projects and wells, subject to authentication, project assignment, permissions, and ordinary domain prerequisites.
- Do not introduce project-level or well-level module enable/disable settings, availability inheritance, a feature-toggle registry or a module availability resolver for this purpose.
- Availability does not imply that every user is authorized to use every operation, that all input data exists, or that unimplemented capabilities should be shown as usable.
- Preserve independent module-specific settings and the approved Project -> Well -> Module unit/precision preference inheritance. These settings are separate from availability and authorization.
- Do not infer new module lifecycle or availability rules from data absence.

## MOD-010 — Minimal Foundation + Dependency-aware Vertical Slices

Build only the foundation needed for the next authorized slice, then deliver cohesive, end-to-end features in dependency-aware order. Do not implement the complete future infrastructure before delivering a usable capability.

Foundation areas include database connectivity, authentication and authorization, shared contracts, unit conversion, versioning and locking, and the application shell, to the extent required by each slice. Essential security and historical integrity are not optional or deferrable for features that require them.

Illustrative progression (not an approved fixed backlog):

| Stage | Example scope |
| --- | --- |
| Minimal foundation | Existing workspace setup and essential shared infrastructure |
| Core entities | Organization, Project, Well |
| Operational context | Rig assignments, Wellbore, Hole Sections |
| Engineering data | Mud Tests, Inventory, Pumps, Drill String and other needed data |
| Engineering calculations | Hydraulics, pressure, volume and related calculations |
| Reporting | Daily Report, PDF, Recap and Analytics |

Independent slices can be delivered earlier when their actual prerequisites are satisfied. Audit the existing repository before choosing implementation order; do not assume scaffolding is absent or complete. Resolve blocking open decisions before implementing the affected behavior, especially deferred authentication requirements, domain rules, and engineering inputs.

For each authorized slice:

1. Clarify the module's actual requirements, dependencies, permissions, data ownership and invariants with the owner.
2. Record approved domain decisions in the relevant documentation.
3. Implement the necessary persistence, contracts, API operations and UI as one coherent capability, reusing the existing stack.
4. Review the change and run relevant existing repository checks (type checking, lint, build and existing tests) when available. Report actual results, blockers and unverified behavior.
5. Present a focused handoff for owner review before extending the scope.

The owner's testing policy remains mandatory: do not create, generate, modify or delete tests, test fixtures, snapshots, test configuration, test infrastructure or testing dependencies without explicit authorization. Do not use TDD by default. Verification criteria do not authorize test creation.

## Implementation acceptance criteria

The following are review criteria for future authorized implementation, not instructions to generate tests or code now.

| Scenario | Expected behavior |
| --- | --- |
| Consumer needs another module's data | Use a public operation or controlled read query, with authorization and temporal rules applied. |
| Consumer needs to change another module's data | Use the owner's authorized operation; preserve its business invariants and history. |
| Cross-module cascade encounters an error or conflicting required lock | No partially committed business changes; follow DB-013. |
| Report generation encounters missing daily data | Leave the corresponding information empty unless the owner approved an applicable carry-forward exception. |
| A live source value changes | Resolve applicable current inputs on the next live computation without automatically rewriting recorded history. |
| User lacks project assignment or operation permission | Deny access, including shared reads and protected derived outputs. |
| A new well is created | Implemented applicable modules are available without enable/disable configuration; authorization still applies. |
| New module is simple | Use only the files and layers needed for its responsibility. |
| New dependency, event system or workspace is proposed | Obtain owner approval before adoption. |

## Open decisions and implementation scope

- Final grouping of the 28 capabilities into modules and submodules, exact entity ownership, public interfaces, and feature-specific data models and workflows.
- Exact API and frontend architecture, report assembly interfaces, export format and calculation engine contracts.
- How cross-module data resolution and transactions are implemented, including read consistency, dependency discovery, and the already-open authorization policy for aggregate/derived outputs.
- Exact import-boundary enforcement, file layout, and implementation order based on actual repository state.
- Existing unresolved database, unit, domain and authentication decisions remain open; this document does not approve their implementation details.

Do not create speculative folders, services, packages, dependencies, schemas, migrations or tests just because a capability is in the catalogue. Implement only authorized work, keep architecture decisions traceable, and raise missing or contradictory requirements with the owner.
