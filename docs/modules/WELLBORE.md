# Wellbore backend

## Identity and workspace

Wellbores own path identity, parentage, continuous kickoff MD, name and operational status.
A well belongs to a project within an organization. All routes resolve the well through that chain
before accessing wellbores. The API returns engineering records and stable identities. The [Geometry workspace](../../apps/web/src/features/wellbore/wellbore-screen.tsx)
loads the configured project and wells via `/inventory-wells`. It loads all hierarchy pages
before enabling creation. **New wellbore** creates the root and **New sidetrack** adds a child
to the selected bore. Both require an explicit initial status.

**Rename** acquires a lease, checks the current version and renews the lease while the dialog
is open. **History → View tree** reads the hierarchy at the exact recorded timestamp.
**Restore** requires confirmation and obtains a lease before restoring the selected name.
Refresh after a conflict. The **South Field · Sample** option uses separate in-memory data.
For a live well, select a bore and use **Add section → Review impact → Save**. Select a row or drawing to edit, remove or inspect history. **Deleted geometry** provides access to earlier versions. A failed request shows an error. Only the sample workspace and unsaved form inputs are transient.

| Decision | Approved direction and implementation boundary |
| --- | --- |
| WB-001 | One [wellbores table](../../packages/db/src/schemas/wellbore.schema.ts) represents roots, sidetracks and nested sidetracks. |
| WB-002 | A well can remain empty until manual root creation. One root at most. Each branch has one existing same-well parent. Siblings and nesting have no application depth cap. |
| WB-003 | A sidetrack references its parent and a measured depth along that path. No section or survey ID is required. |
| WB-004 | Record continuous MD from the well reference, qualified by path. After [migration 0004](UNITS.md), original MD supports ft and m. Canonical MD stays in feet. No local depth column, datum, TVD or TVDSS inference. |
| WB-005 | Require one of `planned`, `drilling`, `suspended`, `completed`, `abandoned` at creation. Status is independent of permission, parent status and deletion. Changes await approved transitions. |
| WB-006 | Ancestor records retain source IDs and versions. Their applicability is unresolved by owner decision. No inheritance is inferred from kickoff alone. |
| WB-007 | Actual and Planned records have independent identities and histories. Pairing is deferred. Unmatched records must remain identifiable. |
| WB-008 | Physical hole sections belong to wellbores. Existing Inventory `sections` belong to wells and retain their names, IDs and foreign keys. No Inventory mapping exists. |
| WB-009 | The six component kinds use the owner-approved dimensions below. Physical clearance and flow-path rules remain open. |
| WB-010 | Future surveys own their versions per wellbore. Missing surveys supply no trajectory information. |
| WB-011 | Strict Zod input and output contracts, service scope and depth checks, transactional DB constraints. An unverified upper extent is reported separately from invalid input. |
| WB-012 | Central snapshots and audit events for creation, rename and supported restore. Historical hierarchy uses recording time. Geometry uses its own source versions and recording times. Operational effective dates are deferred. |
| WB-013 | Pessimistic edit leases and expected versions for writes to existing records. No bore reparenting, kickoff changes, bore deletion or dependent rewrites. Geometry records support soft deletion. |
| WB-014 | Additive [migration 0003](../../packages/db/migrations/0003_wellbore_foundation.sql) requires separate review and explicit application. No backfill or automatic root creation. |
| WB-015 | [Shared contracts](../../packages/contracts/src/wellbore/wellbore.contract.ts) and [Eden-compatible routes](../../apps/api/src/modules/wellbore/index.ts) expose the phase 1 API below. |
| WB-016 | [Service](../../apps/api/src/modules/wellbore/wellbore.service.ts) owns rules and transaction boundaries. [Queries](../../packages/db/src/queries/wellbore.ts) own persistence. [Units](../../packages/units/src/depth.ts) validate canonical feet. |

## API and access

Use the [local Inventory configuration](INVENTORY.md#local-use), including
`INVENTORY_LOCAL=true`, the configured organization, project and actor UUIDs, development mode,
and a direct loopback binding. A single trusted local operator shares the API process session.
Keep the port private. No production authentication, assignment checks or production access
are provided. Changing the project selection in the web prototype does not change server access.

The collection is `/api/v1/wells/:well_id/wellbores`. Paths below are relative to that collection.
All writes require JSON. Supply the actual wellbore UUID for `:id`.

| Method | Path | Meaning |
| --- | --- | --- |
| GET | collection | Paged hierarchy with parent IDs. Optional `recorded_as_of`. |
| POST | collection | Create a root or a child. Returns 201 and version 1. |
| GET | `/:id` | Read the current record. |
| PATCH | `/:id` | Rename using `name`, `lock_id`, `expected_version`. |
| GET | `/:id/versions` | Paged snapshots, latest first, with version UUID, actor, recording time and operation. |
| POST | `/:id/restore` | Restore a name using `version_id`, `lock_id`, `expected_version`. Reject incompatible immutable fields. |
| POST | `/:id/lock` | Send `{}` to acquire a five-minute lease. |
| POST | `/:id/lock/renew` | Send `lock_id` before expiry. |
| DELETE | `/:id/lock` | Send `lock_id` to cancel. |

Create a root with a trimmed name of 1–128 characters, explicit status and both branch fields null.

```json
{"name":"Main Bore","status":"planned","parent_wellbore_id":null,"kickoff_md":null}
```

For a child, set `parent_wellbore_id` to the parent's UUID and supply
`kickoff_md` as an object such as `{"value":1800.5,"unit":"ft"}` or `{"value":3048,"unit":"m"}`. The client cannot set
IDs, canonical MD, versions or authorization scope. The service derives `kickoff_md_ft`
and stores it together with the original value and unit using double precision without rounding.
MD must be finite, nonnegative and at least the parent's kickoff when present. Equality is allowed.
A root has `parent_extent_check = not_applicable`. For branches, `unverified` means that
no authoritative upper path limit has been checked. It does not certify physical reachability.

Use `page` starting at 1 and `page_size` from 1 to 100, default 25. Assemble the tree by ID across
all pages. A parent can appear on another page. Each read transaction uses a repeatable snapshot,
and current pages can shift between requests. Current results use creation time then ID.
For a historical hierarchy, use the same inclusive ISO timestamp with time zone and up to six
fractional digits for every page. The API chooses each entity's highest version recorded by
that instant from scoped snapshots and orders the result by entity ID. Recording time does not
establish an operational date. Access still depends on the current well scope.

## Integrity and recovery

Writes lock the scoped well row within a short transaction. A unique partial index enforces
one root even for concurrent insertions. A composite foreign key keeps parents in the same well.
The service only adds newly assigned IDs below existing nodes. Migration 0003 includes a
handwritten PostgreSQL guard alongside the generated DDL. It requires a pre-existing parent
with a compatible kickoff, preventing cycles within multi-row inserts. It also blocks path,
status and deletion changes. Review this guard before enabling any of those operations.
The Drizzle snapshot alone does not capture the function or trigger.

A lease does not keep a transaction open between requests. Saving checks actor, session,
scope, lock ID, expiry and expected version. A real change creates a new business snapshot
and audit event in the same transaction. An unchanged save releases the lease without a
version. Failed writes roll back. After conflicts, read the current record before retrying.
A restart changes the session ID and previous leases must expire.

Out-of-scope resources return 404. Missing local access returns 403. Invalid input returns
422. Duplicate roots, stale versions, contention and expired leases return 409 with distinct
shared error codes. Use the response request ID for diagnosis.

## Physical geometry

[Migration 0006](../../packages/db/migrations/0006_geometry_and_setup.sql) adds [wellbore_geometry](../../packages/db/src/schemas/geometry.schema.ts). A composite key references the existing well and bore. Each component has a server UUID, optional name, immutable layer and kind, original measurements, canonical measurements, version, timestamps and deletion metadata. The wellbore guard from migrations 0003 and 0004 still protects path identity. Inventory uses its original well-owned sections and foreign keys. No records are copied, mapped or seeded.

| Kind | Meaning of diameter | Inside diameter |
| --- | --- | --- |
| Hole section | Physical hole diameter over the named or unnamed interval | Null |
| Open hole | Hole diameter of the unlined interval | Null |
| Casing, Liner, Tubing | Outside diameter | Required, positive and strictly smaller than OD |
| Restriction | Diameter of the clear opening | Null |

Each interval has continuous, finite MD with 0 ≤ top < bottom. Positive finite diameters and mixed units are validated through the [contract](../../packages/contracts/src/wellbore/geometry.contract.ts), service and database constraints. The server converts ft or m to feet and in or mm to inches via the shared registry. Values and units are stored together with canonical numbers. Editing starts from original measurements. Changing an inline unit converts the draft value. Table and diagram use resolved Geometry preferences. Changing preferences writes no geometry.

There is no global overlap prohibition. Layer, owner and component kind cannot change through editing or restoration. Actual and Planned may exist independently without a matching record. No association is inferred. Weight, grade, wall thickness, drift, hydraulic diameter, clearance checks, casing string assemblies, capacity and volume calculations remain outside this slice.

## Resolution and history

[resolveGeometry](../../apps/api/src/modules/wellbore/geometry-resolver.ts) checks project and well access then follows immutable same-well parents. Owned mode returns the bore's records. Resolved mode also lists live ancestor candidates with their original identity, source bore, version and interval under **Unresolved**. The owner deferred application of inherited components. No clipping, implicit pairing or copying occurs. The inherited list is empty. A branch is incomplete for engineering use. The workspace does not certify physical reachability or applicability of an interval relative to kickoff. Both table and schematic use the same response. The diagram is a schematic along MD with exaggerated widths. A future Survey module must supply actual trajectory coordinates and their source versions.

Use **History → View geometry** to read the tree and geometry at an inclusive recording timestamp. Historical lookup selects each scoped entity's latest version at that instant before separating deleted records. Raw measurements are retained in history and the table uses active display preferences. Historical views are read-only. Return to current before editing. Recording time has no operational-date semantics.

## Geometry API

Append `/:wellbore_id/geometry` to the wellbore collection. The [routes](../../apps/api/src/modules/wellbore/geometry.routes.ts) share its development access restrictions.

| Request | Behavior |
| --- | --- |
| GET | Optional mode owned or resolved (default), layer Actual or Planned and recorded_as_of with up to six fractional digits. Returns owned, deleted, inherited and unresolved arrays. |
| GET /:geometry_id/versions | Paged snapshots with version UUIDs, actions, actor and exact recording timestamps. |
| POST /:geometry_id/lock | Acquire a five-minute lease with an empty JSON object. |
| POST /:geometry_id/lock/renew or DELETE /:geometry_id/lock | Renew or cancel using lock_id. The editor renews every two minutes. |
| POST /preview | Review create, update, delete or restore. Existing rows require geometry_id, lock_id and expected_version. Restore specifies version_id. |
| POST /apply | Confirm the same change with proposed_id, signed token and source scope. |

The [service](../../apps/api/src/modules/wellbore/geometry.service.ts) rechecks ownership, version and lease in the write transaction, serializes on the well and verifies the preview against the current bore and proposed state. Reopen or review again after conflicts. A real change saves the row, full snapshot and audit event atomically. No-op confirmations release the lease without a version. Restoring different content or a deleted record creates a new version on its original ID.

No saved dependent calculations, applied ancestor links, daily report results or recaps consume geometry yet. Only source confirmation is accepted. No dependent locks or propagation are needed at present. Before adding saved consumers, implement dependency discovery, renewed preview on change and atomic, scoped execution under [DB-013](../architecture/04-database-design.md). See the [audit](PERSISTENCE.md) for runtime coverage.
