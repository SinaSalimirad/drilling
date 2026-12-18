# Local demo data

Run `bun run db:seed` from the repository root after applying migrations through 0003. The seed runs only on demand. Use a private development database with a loopback `PGHOST` and an explicit `PGDATABASE`. In the root [.env](../../.env.example), set `NODE_ENV=development`, `API_HOST=127.0.0.1`, `INVENTORY_LOCAL=true` and the three inventory UUIDs.

The command uses the configured organization, project and operator. It creates missing records with the supplied IDs. A new operator is an ordinary member without a password. Existing project and operator IDs must belong to the configured organization.

- Select **DMR Demo · SF-024** for a directional well with a nested sidetrack, a planned sibling and a main bore with two name versions.
- Select **DMR Demo · SF-025** for a vertical well with an abandoned bore and returned stock. Each well has its own rig and three inventory sections.
- Open **Inventory** for the three dates ending on the first run's local calendar day. The nine movements include stock carried across a day without a movement. Five project products include three priced products, equipment without a price and an unused product.

One transaction covers the entire import. The first version of a well named exactly `DMR Demo · SF-024` in the configured project marks the demo as installed. Reserve this name for the seed. Further runs preserve edits and original dates, including after a rename. They do not replenish deleted data. Wellbore deletion is currently unavailable.
