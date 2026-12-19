# Well and Rig Setup

[DM-002](../architecture/07-domain-model.md#dm-002--integrated-well--rig-setup-with-explicit-migration) · [Projects UI](../../apps/web/src/features/projects/) · [API](../../apps/api/src/modules/projects/) · [Rig contracts](../../packages/contracts/src/rigs/rig.contract.ts) · [Migration 0007](../../packages/db/migrations/0007_rig_assignments.sql)

## Status

The UI, contracts, domain transactions, PostgreSQL queries and migration are implemented. Migration 0007 is **unapplied**. Assignment writes, overlap enforcement, rollback, browser reload and restart persistence await an approved upgrade. Use the existing trusted development operator described in [Inventory](INVENTORY.md). Setup is scoped to the operator's organization. Operational modules still require their separately configured project.

## Create Well

Select a Project in Wells and choose **Create Well**. Enter the Well name, type and optional designation. Leave Rig Information empty for an unassigned Well. To assign a Rig, enter its name, type and first effective date. Rig type starts blank. **Clear Rig** also clears the assignment date. Ordinary Edit Well accepts only Well fields.

| Rig type | Depth behavior |
| --- | --- |
| Empty | Depth disabled. No Rig fields or assignment date may be supplied. |
| Onshore | Depth disabled and cleared. The API accepts omitted or null depth. |
| Offshore | Depth enabled and required. Zero is valid. |

Both creation and Migration use the same Rig controls and strict shared contract. Validate 0–99,999.99 with at most two decimals in the entered depth unit. The input starts in the Project unit for a new Well or the effective Well unit during Migration. An inline selection only changes the draft unit. [Unit Settings](UNITS.md) controls live display precision. The API converts once with the shared depth registry and preserves original value, unit and full canonical feet in the same transaction.

Creation always gives a supplied Rig a new ID in the selected Project. Names may repeat. The service records the Well and, when supplied, the Rig and first assignment through the shared business version and audit writer. A failed operation rolls back the transaction.

## Migration and Rig history

Choose **Migration** on an existing Well. Review the Well and the open-ended assignment, which may be scheduled in the future. Select a Project Rig by ID, identified by name, type and ID prefix, or create a new Rig. Enter the effective calendar date and optional remarks. Confirming also supports a first assignment.

Each start must be strictly later than all previous starts. The old assignment ends on the new start, exclusively. A Rig released on a date may start elsewhere that day. A proposed open-ended assignment conflicts with any destination booking ending after its start or having no end, including future bookings. No other Well's assignment is changed.

The dialog uses the renewable Well Setup lease. The write transaction locks the scoped Project and Well, verifies the lease and Well version, compares the expected assignment ID and version (or null), and locks and verifies an existing destination Rig. It versions the old assignment's closure and the new assignment, saves audit events and consumes the lease atomically. Well identity and version stay unchanged. No assignment restore, cancellation, unassignment or correction is exposed.

**Rig history** lists intervals and remarks newest first. Choose an operational date to resolve the interval containing that day, including an explicit unassigned result before the first start. Expand recorded versions to see immutable assignment and Rig snapshots, original depth and recording time. A recorded open interval can subsequently have a closed live version.

## API

Routes below are relative to `/api/v1/projects/:project_id`. The server validates organization and project ownership. Collections use the existing page and page_size conventions.

| Request | Contract |
| --- | --- |
| POST /wells | Existing name, type and nullable designation. Supply both rig and effective_from or neither. Offshore water_depth contains value and unit. Returns the Well. |
| GET /setup-units | Effective Project settings or Well settings with well_id. Uses the existing settings resolver. |
| GET /rigs | Project Rig choices, IDs, versions and measurements. Availability is rechecked on write. |
| GET /wells/:well_id/rig-assignments | Paginated history with recorded versions and latest open assignment. With operational_date, applicable is the matching assignment or null. Without a date no resolution is requested. |
| POST /wells/:well_id/migrate | Well lock_id and expected_version, expected_assignment as null or id and version, effective_from, optional remarks and destination. Existing destinations use kind existing, id and version. New destinations use kind new and rig. Returns the new assignment. |

Invalid dates return 422. Unavailable Rigs return 409 RIG_UNAVAILABLE. Lease and version conflicts use shared Setup errors. Mutations do not retry automatically.

## Storage and upgrade

The local read-only inspection found two Projects, one Well, zero Rigs and zero legacy links, with migrations through 0006. Inspect each target independently. Do not apply 0007 without approval.

- The Drizzle migration transaction locks wells and rigs before inspection. Legacy links have no verified start dates. Legacy Offshore Rigs lack either depth or verified units. Any link, Offshore Rig, populated legacy depth or blank Rig name stops the upgrade and reports affected IDs. Obtain owner-approved remediation and repeat inspection. No timestamps, names or units are inferred. Existing valid unlinked Onshore rows retain their IDs and start at version 1 without synthetic history.
- The original water_depth uses unconstrained numeric with explicit range and precision checks to avoid implicit rounding. water_depth_unit and double precision water_depth_ft are checked alongside the Rig type. The original wells.rig_id and foreign key remain for compatibility, constrained to null. Only rig_assignments defines operational relationships.
- Each assignment has a stable UUID, project_id, well_id, rig_id, effective_from, nullable effective_to, remarks, version and recording timestamps. Composite foreign keys enforce common Project ownership. The Project determines organization. Existing assignments block Well removal.
- Two PostgreSQL GiST exclusion constraints protect Well and Rig intervals even under competing writes. A singleton UUID range matches exactly one ID, allowing native range indexes without extensions. These constraints and the upgrade guard are maintained in SQL alongside the generated Drizzle schema.

## Reporting and verification boundaries

New Daily Reports must resolve by Well and explicit operational date, then record assignment and Rig version references, values and effective display settings. Reproduce historical reports from their recorded context. Keep Well numbering, recaps, Wellbores, geometry, inventory, pumps, mud systems, properties, calculations and unit preferences unchanged. Reporting, day cutoffs, intraday changes and historical corrections remain deferred. Any future restore must create a new version. Corrections affecting saved dependencies require DB-013 preview, confirmation, revalidation, scoped locking and atomic execution.

After an authorized upgrade, verify mixed units and zero, partial inputs, failed writes, competing leases and overlapping future bookings, adjacent intervals, cross-scope denial, recorded versions, reload and service restart. Check the upgrade guard separately in an authorized environment with legacy data.
