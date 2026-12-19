# Operational persistence audit

The operational workspaces use the Eden client in `apps/web/src/lib/api.ts`, browser-safe Zod contracts, Elysia services and PostgreSQL. [Local access](INVENTORY.md#local-use) uses a single trusted development operator. Setup works within the configured organization. Operational modules check the configured project regardless of the project selected in Setup. Authenticated production access remains deferred.

| Capability | Baseline and storage | Coverage and gaps |
| --- | --- | --- |
| Organizations | Backend only, organizations and members | Existing ID scopes Setup. No operational organization editor. |
| Projects and wells | Partial, projects and wells | Formerly list and create only. [Setup](INVENTORY.md#project-and-well-setup) now includes leased edits and guarded soft deletion, versions and audit. Writes await runtime verification. |
| Rigs | Backend storage only, rigs and wells.rig_id | Project-scoped FK, seed support. No Rig workspace, temporal assignments deferred. |
| Products | Persisted catalog and project links | Products uses project-products. Project edits use leases and versions. Removal checks inventory history and retains the catalog. |
| Inventory | Persisted movements, well sections and project products | Dated CRUD with section FK, locked writes and version history. Stock is derived. Sections are a lookup. History and restore are API operations. |
| Prices | Persisted in project products | Decimal prices and price versions share the product record and edit guards. |
| Unit Settings | Persisted overrides | Project, well, Geometry and Pumps resolve from unit_preferences. Empty scopes use inherited defaults. Leased writes, snapshots, restore and reset. |
| Wellbores | Persisted identity | Hierarchy, initial status, original kickoff MD, rename and restore with history. Path mutations remain restricted by PostgreSQL. |
| Physical geometry | Frontend only at baseline | Now persisted through [Wellbore](WELLBORE.md), including record history, soft deletion and restoration. Ancestor applicability is unresolved. |
| Mud Pumps | Persisted register, configurations and daily operations | [Pumps](PUMPS.md) uses leased edits, review, version history and restore. Flow is derived. |
| Report shell and sample geometry | Sample | Open project and Well details use Setup in operational views. Report sample dialogs are labeled and have no authority over live queries. No saved reports, dependent hydraulics or recaps exist here. |

Business snapshots and successful audit events share the write transaction. Edit leases use actor, process session, project and resource identity. Restarting the process invalidates pending signed confirmations and leaves existing leases to expire. PostgreSQL uses the named Compose volume postgres_data at /var/lib/postgresql. No container recreation or offline storage is required.

## Verification boundary

Migration 0006 was applied to the authorized local development database. The running container mounts drilling_postgres_data at /var/lib/postgresql. No container was recreated. HTTP reads before and after restarting the development service returned two projects, five configured wells, seven project products, and successful sections, inventory, hierarchy, pump and settings responses for all five wells. The same counts after restart verify availability of existing records. No persistent preference overrides or daily pump operations were present. Pump register and configuration records existed. No changes were made to those modules.

In Firefox, an authorized Actual Casing on the seeded SF-024 main bore was saved with mixed units, updated, soft-deleted and restored from v1. The restored record remains visible at v4. PostgreSQL held four snapshots and four matching audit events. A no-op kept v4, a competing lease was rejected, and an oversized ID failed preview with HTTP 422. Recorded-time v2 returned 325 m and current v4 returned 300 m. Planned filtering excluded the Actual record. A nested sidetrack had one unresolved source and no inherited geometry. Using the source bore under another well returned 404.

The restored row survived a browser refresh, changing wells and bores, navigating away and back, a service restart and a fresh browser profile after reselecting the well. Setup edit dialogs acquired and released leases without business writes. No active leases remained. No test artifacts were added. Still verify other component writes, Planned changes, first-time preference saves, pump operations, Setup mutations, cross-organization denial, lease expiry, stale confirmations and transaction rollback in an authorized environment.
