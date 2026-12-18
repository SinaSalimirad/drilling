# Wellbore backend

## Phase 1 scope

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
Section edits for all wells are local drafts cleared on reload. No geometry is submitted to
Inventory or to the wellbore API.

| Decision | Approved direction and implementation boundary |
| --- | --- |
| WB-001 | One [wellbores table](../../packages/db/src/schemas/wellbore.schema.ts) represents roots, sidetracks and nested sidetracks. |
| WB-002 | A well can remain empty until manual root creation. One root at most. Each branch has one existing same-well parent. Siblings and nesting have no application depth cap. |
| WB-003 | A sidetrack references its parent and a measured depth along that path. No section or survey ID is required. |
| WB-004 | Record continuous MD from the well reference, qualified by path. After [migration 0004](UNITS.md), original MD supports ft and m. Canonical MD stays in feet. No local depth column, datum, TVD or TVDSS inference. |
| WB-005 | Require one of `planned`, `drilling`, `suspended`, `completed`, `abandoned` at creation. Status is independent of permission, parent status and deletion. Changes await approved transitions. |
| WB-006 | Future effective geometry will resolve applicable ancestor components by reference, preserving source and version identity. No inheritance is inferred from kickoff alone. |
| WB-007 | Future Actual and Planned sets remain independent. Explicit links may support comparison. Storage, cardinality and matching rules are deferred. Unmatched records must remain identifiable. |
| WB-008 | Physical hole sections will belong to wellbores. Existing Inventory `sections` belong to wells and retain their names, IDs and foreign keys. Mapping and interval rules remain open. |
| WB-009 | Future component ownership covers holes, casing, liners, tubing, open hole and restrictions. Dimensions, overlap and flow-path validation require engineering review. |
| WB-010 | Future surveys own their versions per wellbore. Missing surveys supply no trajectory information. |
| WB-011 | Strict Zod input and output contracts, service scope and depth checks, transactional DB constraints. An unverified upper extent is reported separately from invalid input. |
| WB-012 | Central snapshots and audit events for creation, rename and supported restore. Historical hierarchy uses recording time. Operational effective dates and geometry version references remain deferred. |
| WB-013 | Pessimistic edit leases and expected versions for writes to existing records. No reparenting, kickoff changes, deletion or dependent rewrites. |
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

## Next phases

Phase 2 requires physical section definitions, interval boundaries and association rules.
Phase 3 requires component-specific inheritance, incomplete-data handling and historical
source references. Phase 4 adds validated components and survey integration. Phase 5 requires
dependency discovery, impact preview, explicit confirmation, stale-plan detection and
atomic scoped locking under the [cascade policy](../architecture/04-database-design.md).
No geometry, propagation, engineering calculations or survey algorithms are implemented here.
