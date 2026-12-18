# Inventory backend review

## Local use

The API defaults to closed. Use a private development database and bind the API directly to `127.0.0.1`. Never forward the port or expose it through a proxy. Anyone with local access can act as the configured operator. Authentication, user permissions and project assignment checks are deferred.

1. Review the [schema exports](../../packages/db/src/schemas/index.ts) and prepare the database separately. The API does not run migrations. Existing projects and products need organization IDs. Existing inventory needs a project, project product, operational date and well section. Resolve duplicates, invalid balances and legacy history explicitly before enforcing constraints. Check whether the enum `p` already exists before migrating to `product_meta_data_origin`.
2. Provide an existing project and its well. Use a valid section ID for that well. The current [sections schema](../../packages/db/src/schemas/section.schema.ts) stores only the ID and timestamps. Inventory checks for conflicting sections on the same well and day but cannot verify that the section belongs to the well. Project, well and geometry management are outside Inventory.
3. Set `NODE_ENV=development`, `API_HOST=127.0.0.1` and `INVENTORY_LOCAL=true` in the root environment. Set the three `INVENTORY_*_ID` values shown in [the example](../../.env.example) to UUIDs. The project must belong to the configured organization.
4. Run `bun run dev:api`. Use `http://127.0.0.1:3000/api/v1` with the default port. Browser requests may come from the API itself or the configured loopback `WEB_ORIGIN`. The web catalog and **Inventory → Unit prices** use the configured API project. The movement table still displays local preview rows.

## API

Use JSON for every write, including DELETE. Collections accept `page` and `page_size` with local defaults of 1 and 25 and a maximum page size of 100. See [the contracts](../../packages/contracts/src/inventory/inventory.contract.ts) for exact payloads.

| Method | Path under /api/v1 | Purpose |
| --- | --- | --- |
| GET, POST | `/project-products` | List active project products or register a product with its origin. Set the price separately in Inventory |
| GET | `/project-products/:id` | Read one active project product |
| POST | `/project-products/bulk-delete` | Submit `items` containing 1–100 distinct project product IDs and their expected versions as `{id, expected_version}` |
| PATCH | `/project-products/:id/price` | Submit a write guard and `unit_price` as decimal text or null |
| GET | `/wells/:well_id/inventory?operational_date=YYYY-MM-DD` | Read active rows for that date |
| POST | `/wells/:well_id/inventory` | Send project_product_id, section_id, operational_date, initial, received, used and returned |
| PATCH | `/inventory/:id` | Submit a write guard and a nonempty `changes` object containing movement counts |
| DELETE | `/inventory/:id` | Soft delete with a write guard. Retain the returned ID and version for restoration |
| GET | `/:entity/:id/versions` | Read recorded snapshots, newest first |
| POST | `/:entity/:id/restore` | Submit a write guard and version_id to restore counts or price |
| POST | `/:entity/:id/lock` | Send an empty JSON object to start editing |
| POST | `/:entity/:id/lock/renew` | Send lock_id to renew for five minutes |
| DELETE | `/:entity/:id/lock` | Send lock_id to cancel |

Use `inventory` or `project-products` for `:entity`. A write guard consists of `lock_id` and `expected_version` from the row being edited. Price edits use the **project product** ID and version. Every successful save releases its lock, including unchanged saves. Refresh after conflicts. A server restart changes the local session ID and outstanding leases must expire.

A confirmed single or bulk removal locks the selected project products in ID order and checks their versions in one transaction. Any inventory history, including a deleted movement, prevents removal. If any row fails, the whole request rolls back. Successful removal soft-deletes the project association and records a version and audit event. The organization catalog, other projects and recorded history remain unchanged. A subsequent registration creates a new association without a price.

## Data rules and review order

- [Catalog](../../packages/db/src/schemas/product.schema.ts) and [prices](src/modules/inventory/prices.ts) use one product per project. The project product ID differs from the organization catalog ID. Missing prices never block entry. A material price is per package. Equipment uses the same price field for a single fixed project amount and has no daily cost. Live views read current contract prices. Historical snapshots retain recorded values.
- [Service](src/modules/inventory/inventory.service.ts) serializes writes on the well inside a short transaction. [Stock validation](../../packages/db/src/queries/inventory-stock.ts) checks all active dates for the affected product, including later days. Initial stock is allowed only on its first active date. One section is allowed per well and date across products.
- [Queries](../../packages/db/src/queries/inventory.ts) derive section, Gregorian month and whole-well totals through the selected date. Only recorded daily rows appear. The editable initial movement is `initial`. The displayed `initial_stock` is derived.
- [History](../../packages/db/src/versioning/history.ts) stores changed snapshots and successful audit events in the same transaction. Restoration revalidates the source values against current constraints. A deletion records the last visible values with operation `delete`. Restore an earlier active version. Access denials and expired lock attempts go to server logs. There is no report cascade or authenticated audit identity in this local implementation.
