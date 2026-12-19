# Mud Pumps

Open **Equipment** to enter Mud Pumps directly. The local development link is [Mud Pumps](http://localhost:5173/?module=Equipment). The project and well list use the same local operator and live well catalogue as [Inventory](INVENTORY.md). The workspace shares the shell's operational date. The shell's sample wellbore explorer does not select database wells.

## Scope and decisions

| Decision | Implemented behavior |
| --- | --- |
| MP-001 | A well owns each pump directly. Rig changes have no effect. |
| MP-002 | Single-acting Triplex only, with three cylinders. |
| MP-003 | Name and stroke length are required. Manufacturer, model, maximum SPM, rated mechanical power and rated pressure are optional. Names may repeat. The selector disambiguates duplicate names using part of the stable ID. |
| MP-004 | A configuration applies from its effective date until the next live configuration. Missing configuration is explicit. |
| MP-005 | Preview inserts, corrections, deletions and restores, then confirm the impact. |
| MP-006 | At most one live operation per pump and operational date. No intraday records. |
| MP-007 | Each pump has its own status, SPM and calculated flow. |
| MP-008 | Volumetric efficiency belongs to the configuration. Enter a percentage in (0, 100]. The API derives the ratio. |
| MP-009 | [Pure calculations](../../packages/calculations/src/pumps.ts) retain full available precision. |
| MP-010 | [Unit Settings](UNITS.md) resolves Project → Well → Mud Pumps independently of Geometry. |
| MP-011 | Central versions, audit events and edit leases apply to all three entities. |
| MP-012 | The public read function resolves pump data for a well and date. |
| MP-013 | [Relational schema](../../packages/db/src/schemas/pump.schema.ts) and [shared contracts](../../packages/contracts/src/pumps/pump.contract.ts) define storage and API boundaries. |
| MP-014 | [One workspace](../../apps/web/src/features/pumps/) contains Daily Operations, Pump Register and Configuration History. |

Each view shows its columns and units even when no records exist. Start with **New pump**, review the specifications and save. Configuration History opens for the new pump. Add an effective configuration and use **Daily Operations → Record** to enter status and SPM. Before saving, **Review** shows theoretical and actual displacement for a configuration. For a daily operation it also shows flow using the configuration effective on that day, or explains why flow is unavailable. Use the Ribbon or row actions to open a dialog. Tables are read-only. TanStack Form owns the draft. TanStack Query fetches data through Eden and refreshes authoritative queries after confirmation. Close or discard the draft before switching context. History offers restoration of previous live versions. Deleted records remain accessible at the bottom of the workspace. Deleted daily operations appear on their operational date.

## Measurements and calculations

Enter positive finite dimensions and optional positive ratings. The API derives canonical values from the original value and unit pairs. Stored input units survive preference changes. Original percentages and ratios are both preserved. SPM has one unit, strokes/min, so original and canonical numbers coincide. Inline units only affect the measurement being entered. Tables and impact results use effective units and display precision. History shows original values.

An active pump requires positive SPM. An inactive pump requires an explicit zero. A missing row remains unrecorded. Exceeding maximum SPM raises a warning and permits saving. Ratings do not certify operating limits. SPM has no assumed averaging interval. No daily volume is inferred.

For liner diameter D and stroke length S in inches and efficiency ratio E, use

- Theoretical bbl/stroke = 3 × π × D² × S / (4 × 9702)
- Actual bbl/stroke = theoretical × E
- Actual US gal/stroke = actual bbl/stroke × 42
- Flow in bbl/min = actual bbl/stroke × SPM
- Flow in US gal/min = flow in bbl/min × 42

The [Well Control School formula sheet, p. 35](https://www.cuddwellcontrol.com/pdfs/well-control-manuals/WCS-Formulas-Charts-and-Tables.pdf#page=38) gives the rounded Triplex coefficient 0.000243. The implementation uses three swept cylinder volumes and the full geometric expression. [NIST Handbook 44, Appendix C](https://www.nist.gov/system/files/documents/2025/12/30/appc-26-HB44-20251222.pdf) gives 231 in³ per US liquid gallon and 42 gallons per petroleum barrel, hence 9702 in³. [NIST SP 811, Appendix B.8](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8) distinguishes mechanical horsepower (550 ft·lbf/s) from other horsepower definitions. The shared registry derives kW using the international foot and standard gravity.

The total sums only active pump flows. A missing operation, uncalculable active flow or empty register yields a null total and an incomplete flag. Explicitly inactive pumps contribute zero. A missing configuration prevents displacement calculation. The active count is available for a complete operation set. Only when the day has no live operations may the count use the most recent prior complete set for the resolved pump roster. A partially recorded day has a null count. Source dates and operation IDs with versions accompany the count. Individual status, speed and flow never carry forward.

## Storage, access and API

[Migration 0005](../../packages/db/migrations/0005_mud_pumps.sql) creates mud_pumps, pump_configurations and pump_daily_operations. Foreign keys link each child to a pump and each pump to a well. Partial unique indexes enforce live dates. Deletion retains rows and records the actor. A pump with live children cannot be deleted. Restore the parent before restoring a child. The migration also admits the pumps module in unit_preferences. Review and apply separately with owner approval.

The [API](../../apps/api/src/modules/pumps/index.ts) uses localProjectApi. Access is closed outside the configured local development boundary. The server verifies well ownership through the configured project and organization and checks the resource's parent. Production authentication, project assignment and per-user permission enforcement await the platform implementation.

Base path is `/api/v1/wells/:well_id/pumps`. Entity names are `mud_pump`, `pump_configuration` and `pump_operation`.

| Request relative to base | Purpose |
| --- | --- |
| GET | Supply operational_date and optional recorded_as_of. Returns the register, configuration timelines, resolved rows, deleted records and summary. |
| GET /:entity/:entity_id/versions | Paginated snapshots, actor, action, version UUID and inclusive UTC recording timestamp. |
| POST /:entity/:entity_id/lock | Acquire a five-minute lease with an empty JSON object. |
| POST /:entity/:entity_id/lock/renew | Renew with lock_id. The editor renews every two minutes. |
| DELETE /:entity/:entity_id/lock | Cancel with lock_id. |
| POST /preview | Submit a create, update, delete or restore action. Returns a proposed snapshot, warnings, affected operations and a signed token. |
| POST /apply | Send the same change, proposed_id, token and confirmed scope (source or all). |

Create and update accept a complete writable input. Optional blank fields map to null. Existing rows require entity, entity_id, expected_version and lock_id. Restore takes version_id. Parent and operational date are immutable. Configuration effective dates can move. A collision requires editing the existing logical record. Writes never accept client-derived canonical measurements.

## Historical correction and reporting

Preview compares effective configuration IDs and versions on each recorded day before and after the edit. This covers both intervals of a move, a late insertion, deletion and restoration. Stroke changes also affect days with a resolved configuration. Preview takes no dependency leases. Its process-local signature binds the editor, well, proposal and pump versions. A process restart invalidates pending confirmations.

Execution serializes writers on the authorized well row, checks source lease and version, recomputes the plan and rejects stale confirmation. The UI refreshes a stale plan for another explicit confirmation. Source scope writes only the source. All scope also locks the affected daily rows in date order. Failure rolls back the transaction. No dependent saved results exist yet. Both scopes leave daily status and SPM untouched when specifications or configuration change. Live flow resolves on read. No artificial daily versions are created.

A business change saves the row, complete snapshot and successful audit event atomically. No-op edits release the lease without a version. Restoring different content produces a new version. Read historical inputs with `pumpSummary(editor, wellId, { operational_date, recorded_as_of })` from the module index. The latest recorded version per entity at the inclusive timestamp is selected before applying deletion and effective dates. Use the exact timestamp from history to retain microseconds.

The read function recomputes from versioned inputs with the current Triplex formula. There is no stored formula revision or independently persisted calculation result. Future Daily Report, Hydraulics, Hole Cleaning and Recap integrations must preserve their own calculation semantics, inputs, source references, results and presentation snapshots. No such modules or saved-result propagation are implemented here.

## Verification still required

On an approved migrated development database, verify backdated changes at interval boundaries, no-op and restore history, cross-well isolation, duplicate dates, stale confirmations, concurrent locks and rollback. Check mixed units and efficiencies, missing inputs, count-only carry-forward, SPM validation and warnings, keyboard navigation and draft cancellation.
