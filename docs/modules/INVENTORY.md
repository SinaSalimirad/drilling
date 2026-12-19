# Inventory backend review

## Local use

The API defaults to closed. Use a private development database and bind the API directly to `127.0.0.1`. Never forward the port or expose it through a proxy. Anyone with local access can act as the configured operator. Authentication, user permissions and project assignment checks are deferred.

1. Review the [schema exports](../../packages/db/src/schemas/index.ts) and prepare the database separately. The API does not run migrations. Existing projects and products need organization IDs. Existing inventory needs a project, project product, operational date and well section. Resolve duplicates, invalid balances and legacy history explicitly before enforcing constraints. Check whether the enum `p` already exists before migrating to `product_meta_data_origin`.
2. Provide an existing project, well and [named section](../../packages/db/src/schemas/section.schema.ts). Migration 0002 adds required section names and well IDs. Databases with existing sections or movements need explicit mapping and backfill before applying these constraints. The API checks the section against the selected well and a composite foreign key enforces the association.
3. Set `NODE_ENV=development`, `API_HOST=127.0.0.1` and `INVENTORY_LOCAL=true` in the root environment. Set the three `INVENTORY_*_ID` values shown in [the example](../../.env.example) to UUIDs. The project must belong to the configured organization.
4. Run `bun run dev:api`. Use `http://127.0.0.1:3000/api/v1` with the default port. Browser requests may come from the API itself or the configured loopback `WEB_ORIGIN`. The catalog, **Inventory → Unit prices** and daily movements use the configured API project. The web view lists project wells and loads records for the selected well and date. It distinguishes missing wells, days without movements and failed requests. Existing rows support editing and removal. For a new row, select the well and operational date, then choose **New entry**. Pick a project product and a section of that well. A sole section is selected automatically. Record initial stock only on the first active day for that product at the well. Edit the existing row for further changes to the same product on the same day.

## Project and well setup

In development, **Data → Project** lists projects in the configured organization and creates a project by name. Choose **Wells** on a project row or open **Data → Well** and select a project. Enter the well name, type and optional designation. The project list shows IDs for local configuration.

These screens use the same local operator and loopback restrictions. They require an existing organization, `INVENTORY_ORGANIZATION_ID` and `INVENTORY_ACTOR_ID`, and can create the first project before `INVENTORY_PROJECT_ID` is set. Selecting a project here leaves Product and Inventory tied to `INVENTORY_PROJECT_ID`. A new well still needs a named section before recording movements. The report explorer remains a preview.

After [migration 0006](../../packages/db/migrations/0006_geometry_and_setup.sql), the project and well lists include current versions. Setup supports editing project names and well names, types and designations. Removal is soft and requires confirmation. Project dependencies include wells, rigs, project products and settings. Well dependencies include a rig assignment, Inventory sections (required by movements), wellbores, pumps and settings. Retained child rows also block removal. Historical snapshots and audit events survive deletion. Existing setup rows start at version 1 without synthetic history.

Use `/api/v1/projects/:project_id/setup/:entity/:entity_id` for project or well edits. Acquire, renew and cancel the standard edit lease at /lock and /lock/renew. PATCH accepts entity, input, expected_version and lock_id. DELETE accepts the two guard fields. The server checks organization and project ownership and serializes dependency checks before saving. Setup selection never changes the configured operational project. Physical geometry does not replace Inventory sections.

## API

Use JSON for every write, including DELETE. Collections accept `page` and `page_size` with local defaults of 1 and 25 and a maximum page size of 100. See [the contracts](../../packages/contracts/src/inventory/inventory.contract.ts) for exact payloads.

| Method | Path under /api/v1 | Purpose |
| --- | --- | --- |
| GET, POST | `/projects` | List or create projects in the configured organization |
| GET, POST | `/projects/:project_id/wells` | List or create wells in an organization project |
| GET | `/inventory-wells` | Read the configured project and a page of its wells |
| GET | `/wells/:well_id/sections` | Read a page of sections for a well in the configured project |
| GET, POST | `/project-products` | List active project products or register a product with its origin. Set the price separately in Inventory |
| GET | `/project-products/:id` | Read one active project product |
| PATCH | `/project-products/:id` | Submit product details, origin and a write guard for the current project |
| POST | `/project-products/bulk-delete` | Submit `items` containing 1–100 distinct project product IDs and their expected versions as `{id, expected_version}` |
| PATCH | `/project-products/:id/price` | Submit a write guard and `unit_price` as decimal text or null |
| GET | `/wells/:well_id/inventory?operational_date=YYYY-MM-DD` | List products through that date, optionally filtered by `project_product_id` |
| POST | `/wells/:well_id/inventory` | Send project_product_id, section_id, operational_date, initial, received, used and returned |
| PATCH | `/inventory/:id` | Submit a write guard and a nonempty `changes` object containing movement counts |
| DELETE | `/inventory/:id` | Soft delete with a write guard. Retain the returned ID and version for restoration |
| GET | `/:entity/:id/versions` | Read recorded snapshots, newest first |
| POST | `/:entity/:id/restore` | Submit a write guard and version_id to restore counts or price |
| POST | `/:entity/:id/lock` | Send an empty JSON object to start editing |
| POST | `/:entity/:id/lock/renew` | Send lock_id to renew for five minutes |
| DELETE | `/:entity/:id/lock` | Send lock_id to cancel |

Use `inventory` or `project-products` for `:entity`. A write guard consists of `lock_id` and `expected_version` from the row being edited. Price edits use the **project product** ID and version. Every successful save releases its lock, including unchanged saves. Refresh after conflicts. A server restart changes the local session ID and outstanding leases must expire.

**Product catalog → Actions → Edit product** changes only the current project association. The organization catalog matches names case-insensitively with the same unit, size and specific gravity. Editing details links the association to a matching or newly created catalog item. The project price is preserved. Any inventory history, including deleted rows, restricts edits to origin. The API rechecks this rule during the write transaction.

A confirmed single or bulk removal locks the selected project products in ID order and checks their versions in one transaction. Any inventory history, including a deleted movement, prevents removal. If any row fails, the whole request rolls back. Successful removal soft-deletes the project association and records a version and audit event. The organization catalog, other projects and recorded history remain unchanged. A subsequent registration creates a new association without a price.

## Data rules and review order

- [Catalog](../../packages/db/src/schemas/product.schema.ts) and [prices](../../apps/api/src/modules/inventory/prices.ts) use one product per project. The project product ID differs from the organization catalog ID. Missing prices never block entry. A material price is per package. Equipment uses the same price field for a single fixed project amount and has no daily cost. Live views read current contract prices. Historical snapshots retain recorded values.
- [Service](../../apps/api/src/modules/inventory/inventory.service.ts) serializes writes on the well inside a short transaction. [Stock validation](../../packages/db/src/queries/inventory-stock.ts) checks all active dates for the affected product, including later days. Initial stock is allowed only on its first active date. One section is allowed per well and date across products.
- [Queries](../../packages/db/src/queries/inventory.ts) derive section, Gregorian month and whole-well totals through the selected date. A product stays visible from its first active movement, including across gaps and when the balance reaches zero. The first-day input is `initial`. The displayed `initial_stock` is the opening balance, equal to the previous closing balance on subsequent days. Never post that balance as another initial movement.
- On days without an entry, the product remains visible with equal opening and closing balances. Blank editable movement counts default to zero on blur or submission. Movement ID, version, section, daily quantities and daily cost are null. **Add** opens the selected product for that day. Only saving creates a movement. Daily report resolution and historical snapshots are unchanged. [Inventory calculations](../../packages/calculations/src/inventory.ts) compute final stock from the initial stock and cumulative movements, and multiply decimal package prices by daily usage without floating-point rounding.
- [History](../../packages/db/src/versioning/history.ts) stores changed snapshots and successful audit events in the same transaction. Restoration revalidates the source values against current constraints. A deletion records the last visible values with operation `delete`. Restore an earlier active version. Access denials and expired lock attempts go to server logs. There is no report cascade or authenticated audit identity in this local implementation.
