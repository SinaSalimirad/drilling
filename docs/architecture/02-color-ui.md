# Color UI & Application Shell

Daily Drilling & Mud Report (DDR/DMR) · Owner: Sina

Status: Owner-selected light-only, modern minimalist Ribbon direction. Current implementation and proposed visual refinements are distinguished below. This document does not authorize unrelated implementation or new dependencies.

## 1. Design direction

- Desktop-first engineering workspace shared by web and Electron; responsive web layout.
- Modern, premium, minimalist shadcn/ui appearance with Lucide icons, restrained motion, fine borders and minimal shadows.
- Ribbon is the primary navigation and command surface, not a sidebar.
- Data, engineering measurements and reports take priority over decoration.
- Fixed light appearance; no dark mode, theme switcher or system-dependent theme.

## 2. Application shell

| Region | Responsibility |
| --- | --- |
| Header | Application identity, command search, profile and global actions |
| Ribbon tabs | Home, Data, Mud, Geometry, Equipment, Calculations, Reports, Administration |
| Contextual ribbon | Related command groups with icon and concise label |
| Context controls | Relevant project, well, wellbore and operational date |
| Workspace | Feature-owned screens, tables, forms and engineering views |
| Project Explorer | Optional hierarchy panel, not primary navigation |
| Inspector | Optional contextual details panel |
| Status bar | Actual context, connection, units and relevant view state |

Use only the context dimensions relevant to the feature: Inventory and Daily Report are well-scoped; do not make wellbore selection mandatory for them. Do not present placeholder context or connectivity as real operational state.

### Ribbon behavior

- Expanded, Compact and Collapsed layouts; preserve access to tabs and commands.
- Group related commands, separate groups with quiet dividers, and indicate the active tab and selected command.
- Move groups that do not fit into a More menu. Keep labels accessible in compact mode.
- Current shortcuts: Ctrl+K command search, Ctrl+F1 ribbon toggle, Alt+E Explorer, Alt+I Inspector. Avoid intercepting normal form editing shortcuts.
- Commands must respect context, availability and permissions. Explain unavailable actions; UI visibility is not authorization.
- Reuse the shell command definitions rather than duplicating behavior across toolbar and search.
- Keep feature business logic outside the shell. Routing remains governed by document 03.

Current references: [shell.tsx](../../apps/web/src/app/shell.tsx), [ribbon.tsx](../../apps/web/src/app/ribbon.tsx), [commands.ts](../../apps/web/src/app/commands.ts). Some commands, context and engineering views are still previews; their presence does not imply completed functionality.

## 3. Palette and design tokens

The new visual direction favors cool neutral surfaces, white panels, navy/slate text and restrained blue accents. Exact replacement colors are **proposed, not finalized**. The current stylesheet still implements the previous Stone / Graphite / Cobalt palette.

| Semantic role | Current implementation | Proposed target |
| --- | --- | --- |
| Background | `#F2F1EE` | `#F8FAFC` |
| Card / popover | `#FFFFFF` | `#FFFFFF` |
| Foreground | `#25272B` | `#0F172A` |
| Primary | `#2547C9` | `#1455B8` |
| Border | `#D9D9D7` | `#E2E8F0` |
| Muted foreground | `#626466` | `#64748B` |

The source of truth for currently rendered colors is [tokens.css](../../packages/ui/src/styles/tokens.css). Do not treat the proposed target as permission to change CSS. Validate supporting hover, pressed, accent, input and focus colors together before adopting a replacement palette. In particular, decorative borders are not necessarily sufficient control boundaries.

Use semantic CSS variables (`--background`, `--foreground`, `--card`, `--primary`, `--muted`, `--border`, `--input`, `--ring`, etc.) rather than hard-coded feature colors. Existing sidebar tokens may support auxiliary panels; they do not prescribe sidebar navigation.

### Typography and density

Geist Sans is the current font direction. Prefer tabular numerals, right-aligned numeric columns, explicit units and readable compact labels. Proposed spacing scale: 4, 8, 12, 16, 24, 32 px; proposed radius range: 6–10 px. These are reviewable design defaults, not fixed component dimensions. Avoid excessive cards, large decorative headings and unnecessary whitespace in dense engineering screens.

## 4. Semantic feedback

| Meaning | Light foreground / background |
| --- | --- |
| Success | `#166534` / `#E5F4E9` |
| Warning | `#854D0E` / `#FFF1D6` |
| Error / destructive | `#B42318` / `#FDE9E7` |
| Information | `#2547C9` / `#E9EDFA` |
| Neutral | `#626466` / `#EAE9E6` |

These are current semantic color pairs, subject to contrast review with the new palette. Use text and icons in addition to color. Do not infer engineering limits, report approval states or lifecycle rules from color. Daily reports remain editable according to document 04; Recap finalization is a separate domain boundary.

## 5. Component and interaction rules

- Use shared shadcn/ui-style primitives in packages/ui; keep feature composition in the owning feature.
- Primary actions use primary tokens; secondary actions use neutral or outline treatments. Destructive confirmation uses destructive tokens.
- Tables use quiet grouped headers, readable row separators, consistent numeric alignment and explicit units. Preserve context when scrolling; pin columns only where useful.
- Inventory uses a combined table with grouped daily and cumulative columns and dialog-based editing with explicit Save/Cancel. Do not reintroduce inline cell editing. Derived totals are read-only. Exact inventory fields and operational rules remain governed by the module documentation and approved domain decisions.
- Forms use TanStack Form under document 03. Show field errors near inputs and preserve unsaved input when a recoverable save fails.
- Dialogs have accessible names, focus management, explicit cancellation and clear pending/error states. Do not show a save as successful before server confirmation.
- Distinguish loading, empty, missing, zero, error, disabled, locked and historical read-only states where applicable. Do not invent measurements or carry-forward exceptions. Follow documents 04–07 and 10.
- Use subtle purposeful transitions for feedback and orientation; suggested duration 100–250 ms. Respect reduced-motion preferences. Avoid decorative animation in engineering tables.

## 6. Engineering visualization

Use primary for a single main series, neutral axes and gridlines, explicit units and accurate plotted values. For multiple series, combine distinct colors, line styles, markers and labels. Threshold colors require approved engineering rules. Use semantic chart tokens; do not assign formation, casing or fluid colors without a domain legend. Three.js / React Three Fiber views should use shared background and selection tokens. Chart library and domain-specific legends remain open.

## 7. Implementation

- Shared light tokens live in packages/ui/src/styles/tokens.css; use the existing Tailwind CSS v4 semantic mappings and shared UI primitives.
- Keep `color-scheme: only light`. Future Electron integration should reuse the web renderer and set its native appearance to light.
- Keep shell composition in apps/web/src/app and domain UI in features. Follow document 03 for placement and routing.
- Reuse existing dependencies and components. No new UI framework, animation library or generic component engine without owner approval.
- Do not change runtime code solely to synchronize this document. Implement visual changes incrementally when authorized.

## 8. Accessibility and verification

Target WCAG AA: 4.5:1 ordinary text, 3:1 large text and required non-text indicators. Verify focus visibility, keyboard navigation, dialogs, overflow menus, compact layouts, table readability, semantic states and chart labels. Respect reduced motion. Check actual rendered components rather than assuming token contrast guarantees accessibility.

Follow AGENTS.md testing policy: verification guidance does not authorize creating or modifying tests.

## 9. Implementation status and open decisions

| Area | Status |
| --- | --- |
| Light-only appearance | Implemented |
| Ribbon tabs, grouped commands, layout modes and overflow | Implemented in shell |
| Explorer / Inspector / status bar | Present; context integration remains partial |
| Inventory dialog editing | Implemented |
| New cool-neutral palette | Proposed; current tokens retain legacy palette |
| Exact density, radius and supporting colors | Reviewable defaults |
| Permission-aware commands and real context across all modules | Partial / dependent on authentication and context integration |
| Engineering views and report workflows | Incremental; previews are not production functionality |

This document supersedes the earlier sidebar-first design direction. It does not change domain rules, module ownership, authentication or approved routing architecture.
