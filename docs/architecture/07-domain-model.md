# Domain Model and Entity Relationships

Daily Drilling & Mud Report (DDR/DMR) · Approved architectural direction · Initial implementation guidance

This document records the owner-approved domain-model decisions. Read it alongside `AGENTS.md`, `04-database-design.md`, `05-schema-and-validation.md`, `06-unit-system.md`, and the `maintainable-senior-code` skill. It defines domain ownership, relationships, temporal behavior, and implementation boundaries. It is not a complete ERD, physical schema, module inventory, or authorization to implement every feature.

## Decision log

| ID | Approved decision |
| --- | --- |
| DM-001 | Organization as Root |
| DM-002 | Integrated Well & Rig Setup with Explicit Migration |
| DM-003 | Hierarchical Wellbore Model |
| DM-004 | Complete Well Geometry Model |
| DM-005 | Well-level Daily Report |
| DM-006 | Domain-centric Report Aggregation |
| DM-007 | Exact Date by Default + Explicit Carry Forward Exceptions |
| DM-008 | Structured Operation Timeline + Independent Daily Summary |
| DM-009 | Multiple Independent Mud Systems |
| DM-010 | Well-based Material Inventory |
| DM-010.1 | Material Consumption Analytics |
| DM-010.2 | Daily Consumption and Section Attribution |
| DM-011 | Live Inter-module Dependencies |
| DM-012 | Entity-specific Lifecycle |

## DM-001 — Organization as Root

- Organization is the highest-level domain ownership boundary. Each organization can own multiple projects; each project belongs to one organization.
- Project remains the operational boundary for drilling activities and owns its wells.
- Keep organizations' operational data isolated. The backend must enforce authorization and ownership boundaries; identifiers supplied by a client are not proof of access.
- Shared organization-level resources are supported as a direction, but the ownership of each resource must be approved separately.
- Organization ownership does not imply a particular tenancy or database deployment strategy. Membership, roles, permissions, tenancy enforcement, and resource-sharing policies remain open.
- Unit preference inheritance remains `Project → Well → Module` as defined in `06-unit-system.md`. Do not introduce an organization-level unit preference scope.

## DM-002 — Integrated Well & Rig Setup with Explicit Migration

Rig and Well remain independent entities. Their operational relationship is represented by a time-bound Rig Assignment, not solely by a mutable current rig reference.

### Integrated creation

- Create Well presents Well Information and optional Rig Information in the same form. No separate Rig creation is required beforehand.
- Rig information is optional as a group, not as independently optional identity fields: either omit the entire group or provide both Rig Name and Rig Type.
- Water Depth is applicable only when Rig Type is Offshore. For an Offshore rig, include Water Depth as part of the complete Rig information group; for an Onshore rig it must be absent/null. Do not invent a default Rig Type, name, or depth.
- Validate the complete group on the server as well as in the form. Reject partial groups; do not silently discard supplied information. Preserve zero as distinct from missing where valid under the engineering constraints.
- If the group is omitted, create the Well without a Rig assignment. Otherwise create a new Project-owned Rig and persist the Well, Rig relationship, and applicable history atomically.
- Preserve existing unit preference architecture and applicable water-depth unit and validation conventions.

### Explicit Migration

- After Well creation, expose an explicit action named Migration in the Well editing workspace or Actions menu. Do not include Migration in Create Well.
- Migration changes the operational Rig assignment of the existing Well. Ordinary Well editing must not silently replace the assignment.
- A rig may be assigned to different wells over time, and a well may have different rig assignments over time.
- Each assignment identifies its rig, well, and effective assignment period. Distinguish effective operational time from system recording time.
- Preserve previous assignments and the Rig context of historical operations. Migration must not change Well identity, restart report numbering, move the Well between projects, or automatically transfer engineering records.
- Validate organization/project boundaries and applicable assignment rules in the backend. Apply existing versioning, locking, audit and controlled propagation rules. Commit assignment changes atomically.

### Approved identity, dates and upgrade rules

- The stable Rig ID determines identity. Duplicate names are allowed. Never merge by name. Migration can assign an unassigned Well or change its Rig by selecting an existing same-Project ID or creating a new Rig under the same validation rules.
- Require explicit calendar dates for all starts. Use `[effective_from, effective_to)` with an open end for the last assignment. Each start must follow every previous start, including future bookings. Allow future dates. Resolve each requested operational date directly, returning unassigned outside all intervals. Do not infer a reporting cutoff or intraday semantics.
- Enforce at most one Rig per Well and one Well per Rig on any date, including across scheduled periods. Adjacent intervals are valid. Reject conflicts atomically without ending another Well's assignment. Version the preceding assignment's closure and the new assignment together.
- Historical corrections, cancellation of scheduled assignments and unassignment are outside this release. No fleet management is implied.
- Validate Offshore Water Depth in the entered registry depth unit from 0 through 99,999.99 inclusive with at most two decimal places. Preserve zero, original value and unit, and full server-derived canonical feet. Apply configured display precision only when presenting values.
- Inspect existing data before upgrade. Stop atomically and report affected IDs for undated links, unknown units, unverified meaning or invalid measurements. Obtain explicit remediation approval. Never infer dates from timestamps, assume units or silently change legacy values.

See [Well Setup](../modules/WELL-SETUP.md) for implementation and verification status.

## DM-003 — Hierarchical Wellbore Model

- Each well owns one or more wellbores. The main bore is a root with no parent; a sidetrack identifies its parent wellbore and branch point.
- A sidetrack may branch from the main bore or another sidetrack. Parent and child must belong to the same well; circular relationships are invalid.
- Preserve the identity and history of each wellbore. Creating a branch must not replace or erase its parent's recorded geometry.
- Apply the shared unit architecture to measured depths and other geometry measurements.

Illustrative hierarchy:

```text
Well A
  Main Bore
    Sidetrack 01
      Sidetrack 03
    Sidetrack 02
```

The branch-point measurement definition, depth datum, validation against the parent trajectory, and resolution of shared parent geometry are separate engineering decisions. A parent-child reference alone is not a complete geometry model.

## DM-004 — Complete Well Geometry Model

Support a comprehensive, versioned engineering representation of well geometry, with distinct concepts rather than a single flat table of diameters and depths.

| Concept | Responsibility |
| --- | --- |
| Hole section | Drilled interval and operational section identity. |
| Casing string | Installed casing and its geometry. |
| Casing component | Constituent components of a casing string. |
| Liner | Liner geometry and placement. |
| Tubing | Tubing geometry and placement. |
| Open hole interval | Unlined bore interval in the relevant geometry state. |
| Wellbore restriction | Local geometric restriction. |
| Survey station | Trajectory measurement associated with a wellbore. |
| Geometry snapshot | Historical representation of the relevant engineering geometry. |

These are approved conceptual capabilities, not approved table definitions or mandatory one-table-per-concept mappings.

- Geometry is associated with the relevant wellbore, including the applicable shared path of parent wellbores.
- Preserve geometry history and support reconstruction of the geometry used by a recorded historical calculation or report.
- Separate recorded measurements and equipment information from derived effective geometry and calculated results.
- Use the same effective geometry representation for relevant engineering calculations and three-dimensional visualization. Do not maintain conflicting editable copies for each consumer.
- Use `packages/units` for measurements and `packages/calculations` for pure engineering formulas, consistent with the existing architecture.
- The geometry model is not an implicit permission to carry forward geometry into a daily report. Apply DM-007 to report data selection.

The exact geometry entities, dimensions, constraints, component relationships, derived intervals, parent-path resolution, and calculation algorithms require dedicated domain design. Implement incrementally; do not build a speculative general-purpose geometry engine.

## DM-005 — Well-level Daily Report

- Each daily report belongs to a well, not to an individual wellbore or rig.
- Keep report numbering and the reporting timeline at well scope. Changing rigs or creating a sidetrack does not restart the report sequence.
- Report content can reference relevant wellbore information without changing the identity of its owning well.
- Preserve the operational context used in historical report versions.
- A well-level recap can cover the well's reporting history across wellbores and rig assignments.

Report identity is distinct from report version identity. Report number allocation, multiple reports on a single operational date, operational-day boundaries, timezone, and the handling of multiple wellbores within a report remain open. Do not assume a unique `(well_id, date)` constraint or a specific numbering policy beyond well-level numbering.

## DM-006 — Domain-centric Report Aggregation

Daily Report is an aggregator and presentation boundary, not the owner of engineering source records.

- Each domain module owns its specialized data, business rules, and independent record/version history.
- Modules must be usable without first creating a daily report. Daily Report may own its identity and report-management metadata, but not editable duplicates of module data.
- Resolve the requested well and operational date, obtain the relevant information through module interfaces, and assemble a unified report data model.
- Different module records may have different version numbers. Do not require all versions to match the daily report version or each other.
- Use the module-specific data returned for the requested date; do not copy yesterday's report as the mechanism for resolving domain data.
- Separate data resolution, engineering calculations, report assembly, and rendering. PDF rendering consumes the assembled report data and must not become a second implementation of business logic or database querying.
- Report previews and exports do not by themselves create new business-data versions.

Illustrative data flow:

```text
Independent domain modules
  -> date-aware data resolution
  -> Daily Report Aggregator
  -> unified report data model
  -> PDF / preview / other presentation outputs
```

Recorded report versions must preserve the specific source versions and snapshot values required by DB-001, DB-004, DB-006 and UM-010. This is compatible with independent module ownership; a historical snapshot is not a second editable source of truth.

The exact module response contracts, report metadata, report assembly API, and persistence workflow remain open.

## DM-007 — Exact Date by Default + Explicit Carry Forward Exceptions

The default daily-report resolution rule is `exact_date`: include records belonging to the requested operational date only. If no record exists for that date, leave the corresponding report information empty.

| Policy | Meaning |
| --- | --- |
| `exact_date` | Resolve information for the requested operational date only. Default for all modules/data types. |
| `last_valid_state` | Resolve the last state valid at the relevant operational date or cutoff. Use only for owner-approved exceptions. |

- Distinguish missing information from an explicitly recorded zero.
- Do not infer carry-forward behavior from the apparent stability of a field, equipment type, or module. Only the owner may approve a new exception.
- An exception may apply to one data type within a module rather than to all module records.
- Carry forward by resolving existing source state; do not fabricate or save a new daily record when no change was recorded.
- Do not use records effective after the requested date/cutoff. Preserve the source date and version identity where needed for traceability.
- The treatment of corrections recorded later but effective on an earlier date must respect the distinction between live resolution and recorded history described in DM-011.

### Approved exception

Pump operational state (for example, the number of active pumps) may use the last valid state if no new state was recorded that day. This exception does not automatically apply to daily pump measurements or other equipment information.

Illustrative example for Day 04:

| Data | Day 03 | Day 04 input | Day 04 report |
| --- | --- | --- | --- |
| Mud weight | 12.2 ppg | No record | Empty |
| Pressure measurement | 2,200 psi | No record | Empty |
| Active pump count | 2 | No state change | 2, resolved from last valid state |

No other carry-forward exception is approved by this document. Daily inventory balance, geometry, mud-system state, and any other potential exceptions must be discussed explicitly before applying a carry-forward rule to report output.

## DM-008 — Structured Operation Timeline + Independent Daily Summary

The Drilling Operations module owns both structured operational records and independent daily narrative information.

- Record activities with their operational dates, start/end times or equivalent intervals, and activity types as required by the feature.
- Support a daily textual summary and engineer remarks independently of the structured timeline. Do not require the narrative to be generated from the activity records.
- Derive applicable operational statistics from structured records rather than treating separately editable totals as a second source of truth.
- Preserve operation and narrative history through the shared versioning architecture.
- The daily report consumes the information applicable to its operational date according to DM-007.

The activity catalogue, NPT classification, duration validation, cross-midnight handling, gap/overlap policies, and depth-related activity rules require module-level decisions. A full 24-hour timeline is not automatically mandatory.

## DM-009 — Multiple Independent Mud Systems

- Each well can have multiple mud systems with independent identities, properties, tests, treatments, volumes, and history.
- Keep mud-system information within its owning module rather than within a daily report.
- Preserve historical records when a mud system changes or another mud system is used.
- Daily Report retrieves the relevant daily records according to DM-007. Multiple systems do not imply an automatic carry-forward exception.

The complete operational lifecycle, formal state machine, advanced fluid-transfer management, tank modeling, concurrent-system assignment, and mud-system-to-wellbore relationship are not approved implementation requirements. Define those only when their specific workflows are agreed.

## DM-010 — Well-based Material Inventory

Inventory is independent for each well, even when wells use the same rig. Its scope is the material accounting required for drilling-fluid operations, not a general warehouse management system.

| Field | Owner-defined meaning | Effect on well stock |
| --- | --- | --- |
| `init` | Initial quantity already present on the rig for mud preparation before the relevant operations begin. | Increase / starting amount |
| `used` | Quantity of material consumed in operations. | Decrease |
| `received` | Quantity supplied from our own warehouse and received at the rig. | Increase |
| `returned` | Remaining material sent back from the rig to our own warehouse. | Decrease |

Keep these four meanings distinct. Do not reinterpret `received` as arbitrary inflow or `returned` as arbitrary outflow. Do not treat the initial stock as a new receipt from the warehouse.

A derived stock balance can be expressed, for a material and well in a consistent unit, as:

```text
balance = init + sum(received) - sum(used) - sum(returned)
```

This is the proposed balance derivation, not a finalized storage or reconciliation policy. The initial quantity is conceptually different from the opening balance of a later day. Its precise recording frequency, effective date, and correction rules remain open.

- Changes to one well's inventory must not change another well's inventory automatically.
- Do not assume a continuous rig-level inventory or shared organization-wide inventory ledger.
- Do not create general warehouse, procurement, or inter-well transfer workflows without further approval.
- Preserve material records and corrections in accordance with the database history and cascade requirements.
- Apply the common unit and numeric-precision architecture. Do not invent package-size conversions, material-specific factors, or financial precision policies.

### DM-010.1 — Material Consumption Analytics

Support viewing `used` quantities per material for the following four scopes:

| Scope | Meaning |
| --- | --- |
| Daily | Consumption on the selected operational date. |
| Monthly | Total consumption in the selected month. |
| Hole section | Total consumption attributed to the selected section of the well. |
| Total well | Total consumption over the well's operation. |

Use the same underlying consumption records for all four scopes. Aggregate compatible quantities and applicable effective versions; do not count superseded versions or combine incompatible units/material identities into a misleading total. Do not maintain four independently editable consumption totals. Daily Report and Recap can consume the applicable results through the inventory module.

### DM-010.2 — Daily Consumption and Section Attribution

- Record consumption by well, material, and operational date, with attribution to the relevant hole section.
- Under the owner-defined workflow, a consumption day does not need to be split between multiple hole sections. Do not require activity-level allocation or a multi-section daily allocation workflow.
- Use section identity, not diameter alone, when aggregating by section. Sections of the same diameter can belong to different wellbores or be distinct operational sections.
- The exact relationship between a daily consumption record and its section, behavior outside a section, and the rules for correcting section attribution remain open.

Do not assume monthly calendar conventions, inventory balance carry-forward in daily reports, pricing, batch tracking, negative-stock policy, catalog ownership, or a physical ledger/table design. These require separate domain decisions.

## DM-011 — Live Inter-module Dependencies

For current calculations, resolve required inputs dynamically from the owning modules using the relevant well, operational context, and date. Use the latest applicable recorded version for that context, not the newest record across all dates.

- Live computation does not require pinning every current calculation to a fixed set of source versions or implementing a general stale-detection workflow.
- Each source module remains authoritative for its own information. Do not read unrelated wells or bypass module access and validation rules.
- For date-based report resolution, preserve DM-007 and its explicit exceptions. Do not silently fill missing required inputs with prior-day values or zero.
- Avoid circular dependencies and duplicated engineering formulas. Keep pure calculations separate from data loading and persistence.

### Live results versus recorded history

Live dependencies apply to current calculations and newly assembled previews. They do not authorize automatic rewriting of previously saved reports, stored calculation results, or finalized recaps.

| Context | Required behavior |
| --- | --- |
| Current calculation / unsaved preview | Resolve applicable inputs dynamically and calculate from them. |
| Recorded historical version | Use its recorded source version references and snapshots to reproduce its saved state. |
| Authorized changed save | Create the required new logical version through the shared versioning infrastructure. |
| Historical change affecting other saved records | Follow the existing user-controlled cascade scope, impact preview, explicit confirmation, locking and atomic commit rules. |
| Finalized recap | Preserve its recorded snapshot; a live recalculation must not overwrite it. |

This boundary reconciles DM-011 with DB-001, DB-004, DB-006, DB-007, DB-013 and UM-010. It does not introduce fixed version dependencies as a prerequisite for all live calculations. Historical reproduction and a newly generated view of corrected information are different operations.

The exact inter-module service interfaces, consistency mechanism for resolving inputs, dependency discovery, and saved-result persistence boundaries remain open. Do not build a generic dependency graph, event bus, or stale-result framework merely to satisfy this decision.

## DM-012 — Entity-specific Lifecycle

Use lifecycle states appropriate to each entity's business meaning. Do not impose a universal status enum or a general state-machine framework on all entities.

- Define the approved status values, valid transitions, and business preconditions when designing each entity.
- Validate required transitions and permissions on the backend where applicable, using straightforward domain logic.
- Preserve real saved status changes through the shared history mechanism.
- Distinguish operational inactivity, archival visibility, and logical deletion. They are not interchangeable.
- Continue to respect soft deletion and historical restoration rules from the database architecture.
- Project completion, locking and reopening behavior remain undecided. Do not infer that a completed status automatically finalizes all reports or locks the project.

## Implementation boundaries and review

- Keep domain services in `apps/api`, server-only persistence and centralized versioning in `packages/db`, shared browser-safe contracts in `packages/contracts`, unit logic in `packages/units`, and pure engineering formulas in `packages/calculations`.
- Follow `05-schema-and-validation.md` for naming, types, validation, and errors. Domain policies are not a substitute for database integrity or backend authorization.
- Preserve all confirmed database and unit-system decisions. If a feature exposes a material conflict, identify it for the owner before choosing a new persistence or domain policy.
- Prefer focused vertical slices. Do not create speculative tables, workspaces, abstractions, dependencies, or migrations based solely on conceptual capabilities in this document.
- Do not invent formulas, material definitions, operational policies, status values, report cutoffs, or carry-forward exceptions.
- Do not create or modify tests, fixtures, mocks, test snapshots, test infrastructure, or testing dependencies without explicit owner authorization. Existing tests, type checking, linting, and builds may be run using actual repository scripts. Report what was and was not verified.

### Remaining design decisions

The following are not resolved by approval of this document: tenancy/permissions, exact geometry relationships, daily report numbering and date boundaries, module-specific data contracts, activity classification, mud-system operational policies, inventory recording and financial policies, detailed lifecycle states, project completion, and report/cascade persistence mechanics. Resolve material gaps with the owner before implementation.

