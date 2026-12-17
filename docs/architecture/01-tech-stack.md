# Tech Stack

Daily Drilling & Mud Report (DDR/DMR) · Version 0.2 · Draft (confirmed form and workspace rules updated) · Owner: Sina

This doc lists every technology in the project, what it is used for, and the decisions still open. Items marked **(assumption)** are proposals to confirm.

See the [feature-based folder structure](03-folder-structure.md) for code placement and dependency rules. Web and desktop share the [light-only UI](02-color-ui.md).

## Stack at a glance

### Runtime and tooling

| Layer | Choice | Purpose |
| --- | --- | --- |
| Runtime / package manager | Bun | Runs the API, installs packages, runs scripts and tests |
| Monorepo | Native Bun workspaces | Shared workspaces and root scripts; no Nx or Turborepo (FS-001.2) |
| Language | TypeScript | One language across the whole project |

### Backend

| Layer | Choice | Purpose |
| --- | --- | --- |
| Framework | Elysia | HTTP API on Bun |
| Client-server contract | Eden | Typed client generated from the Elysia `App` type, no hand-written API client |
| Validation | Zod | One schema for API input, API output and frontend forms |
| Database | PostgreSQL | Main data store |
| ORM / migrations | Drizzle ORM + pg | Typed queries and versioned migrations; kept from your previous project |

### Frontend (web and desktop)

| Layer | Choice | Purpose |
| --- | --- | --- |
| Build tool | Vite | Dev server and production build |
| UI framework | React | Component model |
| Routing | TanStack Router | Type-safe, file-based routes |
| Server state | TanStack Query | Fetching, caching and invalidation |
| Forms | TanStack Form (mandatory) | All application forms in web and desktop, with shared Zod contracts where appropriate; no parallel form library |
| Tables | TanStack Table | Products, inventory and report tables with pinned columns |
| Charts | TanStack Chart | Mud property and cost charts |
| Components | shadcn/ui with Tailwind CSS | Accessible, customizable UI components |
| Icons | lucide-react | Icon set |
| Animation | motion | Page transitions and panel animations |

### 3D

| Layer | Choice | Purpose |
| --- | --- | --- |
| Engine | three | WebGL rendering |
| React binding | @react-three/fiber | Three.js scenes as React components |
| Helpers | @react-three/drei | Controls, loaders and common helpers |

### Desktop

| Layer | Choice | Purpose |
| --- | --- | --- |
| Shell | Electron | Desktop app that loads the same web build |
| Packaging | electron-builder **(assumption)** | Installers, Windows first |

### Infrastructure

| Layer | Choice | Purpose |
| --- | --- | --- |
| Containers | Docker and docker compose | Same environment in development and production |
| Web server | nginx | Serves the web build and proxies `/api` to Elysia |

## Why these choices

- **Eden + Elysia + Zod:** the API types flow to the frontend automatically, so a change in a route shows up as a type error in the web and desktop apps.
- **Vite + TanStack:** the app is a logged-in, form-heavy tool, so it does not need server-side rendering; Vite is simpler and works well inside Electron.
- **Three.js through react-three/fiber:** the 3D view stays declarative and driven by the same data as the rest of the UI.
- **TanStack Form for every form:** the owner requires one form management system, including login, CRUD, settings, engineering forms and calculator forms. TanStack Form owns drafts and field validation; TanStack Query owns server state and mutations. API validation remains authoritative. See FS-003.7.
- **One frontend for two targets:** the Electron app reuses the web build, so features are written once.

## Points to check

1. **TanStack Chart:** confirm this is the library you mean. The TanStack family has no long-established chart package; Recharts through shadcn charts is the common alternative.
2. **Client state:** No additional client-state library is selected. Use local React state, TanStack Router, TanStack Query and TanStack Form according to ownership (FS-003.6). Any additional store dependency needs owner approval.
3. **ORM:** Drizzle ORM with node-postgres and Drizzle Kit is confirmed for the initial schema.
4. **Styling:** shadcn/ui needs Tailwind CSS, so it is included here even though it was not in your list.
5. **Testing and CI:** not chosen yet. Proposal: `bun test` for unit and API tests, Playwright for end-to-end flows.