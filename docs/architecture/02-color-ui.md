# Color UI

Daily Drilling & Mud Report (DDR/DMR) · Version 0.1 · Draft · Owner: Sina

Design direction: **Stone / Graphite / Cobalt**

Web and Electron share one light appearance regardless of system preferences. Use Stone for the workspace, white for navigation and panels, Graphite for text, and Cobalt for interactions.

## 1. Core palette

| Color | HEX | Role |
| --- | --- | --- |
| Stone | `#F2F1EE` | Light workspace foundation |
| Graphite | `#25272B` | Headings, values and primary text |
| Cobalt | `#2547C9` | Brand, primary actions, selection, links and focus |

Use green, amber and red for semantic feedback only.

## 2. Visual principles

- **Data-first:** engineering measurements, reports, and tables have priority over decorative elements.
- **Quiet workspace:** Stone and neutral surfaces occupy most of the interface. Use Cobalt sparingly to indicate actionable or selected elements.
- **Flat surfaces:** solid backgrounds, fine borders, minimal shadows; no decorative gradients, glowing effects, or tinted glass panels.
- **Consistent hierarchy:** Graphite for headings and values; derived gray for labels, descriptions and units.
- **Functional color:** do not use color alone for report state, validation, engineering limits or chart series.
- **Shared appearance:** web and Electron use the same light palette.

## 3. Foundation and interaction tokens

| Token (CSS variable) | Light | Purpose |
| --- | --- | --- |
| `--background` | `#F2F1EE` | Main canvas |
| `--foreground` | `#25272B` | Primary text |
| `--card`, `--popover` | `#FFFFFF` | Cards, forms, dialogs, menus |
| `--card-foreground`, `--popover-foreground` | `#25272B` | Text on raised surfaces |
| `--muted` | `#EAE9E6` | Table headers, quiet sections |
| `--muted-foreground` | `#626466` | Secondary labels and text |
| `--border` | `#D9D9D7` | Decorative separators |
| `--input` | `#818283` | Visible input/control boundaries |
| `--primary` | `#2547C9` | Main action |
| `--primary-foreground` | `#FFFFFF` | Main action text |
| `--primary-hover` | `#2241B9` | Main action hover |
| `--primary-active` | `#1E39A1` | Main action pressed |
| `--secondary` | `#EAE9E6` | Secondary actions |
| `--secondary-foreground` | `#25272B` | Secondary action text |
| `--accent` | `#E9EDFA` | Selected rows, tinted interaction surfaces |
| `--accent-foreground` | `#2547C9` | Text on accent surfaces |
| `--ring` | `#2547C9` | Keyboard focus indicator |
| `--overlay` | `rgb(0 0 0 / 42%)` | Modal backdrop |

Use `--primary` for actions and `--accent` for subtle selection backgrounds. Use `--input` for boundaries that identify controls.

### Navigation tokens

Use a white sidebar with a neutral hover surface. Mark the active route with Cobalt fill, white text and `aria-current="page"`.

| Token | Value |
| --- | --- |
| `--sidebar` | `#FFFFFF` |
| `--sidebar-foreground` | `#25272B` |
| `--sidebar-muted` | `#626466` |
| `--sidebar-border` | `#D9D9D7` |
| `--sidebar-primary` | `#2547C9` |
| `--sidebar-primary-foreground` | `#FFFFFF` |
| `--sidebar-accent` | `#EAE9E6` |
| `--sidebar-accent-foreground` | `#25272B` |
| `--sidebar-ring` | `#2547C9` |

## 4. Semantic colors

These are functional exceptions to the three-color brand palette. Use a foreground/background pair, an icon where appropriate, and a written status. Do not equate an increase/decrease in a mud measurement with a good/bad outcome unless an engineering rule determines that outcome.

| Meaning | Light foreground / background |
| --- | --- |
| Success | `#166534` / `#E5F4E9` |
| Warning | `#854D0E` / `#FFF1D6` |
| Error / destructive | `#B42318` / `#FDE9E7` |
| Information | `#2547C9` / `#E9EDFA` |
| Neutral | `#626466` / `#EAE9E6` |

Suggested report mapping (confirm with the reporting workflow): Draft = Neutral; Submitted = Information; Approved = Success; Needs review = Warning; Rejected = Error. The mockup uses green for Submitted; this specification proposes blue for submission and reserves green for approval or confirmed success. If submission itself is the final successful state, green may be appropriate instead.

## 5. Component color rules

| Component | Color behavior |
| --- | --- |
| Dashboard | Stone canvas, white sidebar and panels. KPI values use foreground; Cobalt is for actionable items and the selected trend. |
| Header / toolbar | Surface background, bottom border, muted labels; active filters use accent with accent foreground. |
| Primary button | Primary + primary foreground; hover and pressed use dedicated tokens. One main action per local action group. |
| Secondary / outline / ghost | Secondary fill or transparent surface; foreground text; use input border for identifying outline controls, neutral hover. |
| Destructive button | Destructive fill and matching foreground. Do not use Cobalt for destructive confirmation. |
| Text input / select / textarea | Surface, foreground, input boundary; muted placeholder; ring on keyboard focus. Error uses error text, border and message. |
| Dialog / alert dialog | Popover surface, readable foreground, overlay behind it. Neutral Cancel and one primary or destructive confirmation. |
| Dropdown / command menu | Popover surface, accent hover/selection, visible keyboard focus. |
| Table (TanStack Table) | Card surface, muted header, decorative row dividers; muted hover and accent selected row, with checkbox or other selection marker. Use card background for pinned cells to avoid overlap artifacts. |
| Tabs | Muted foreground when inactive; primary/link color and underline or indicator when selected. |
| Checkbox / switch | Input boundary when off; primary fill when on, with contrasting checkmark or thumb and focus ring. |
| Badge / toast / alert | Semantic foreground and background pairs; text or icon conveys meaning independently of color. |
| Disabled | Muted surface and muted text, no active hover treatment; disabled semantics and cursor as appropriate. |
| Tooltip | Use `--popover`, `--popover-foreground` and a visible border. |

## 6. Data visualization and engineering views

Use Cobalt for a single primary series (e.g. Mud Weight Trend). Use neutral axes, labels and gridlines; plot measured values accurately, with explicit units. A subtle Cobalt area fill is optional, not a gradient.

| Chart token | Light |
| --- | --- |
| `--chart-1` (primary) | `#2547C9` |
| `--chart-2` (comparison) | `#626466` |
| `--chart-3` (reference) | `#25272B` |
| `--chart-grid` | `#D9D9D7` |
| `--chart-axis` | `#626466` |
| `--chart-area` | `#E9EDFA` |

For multiple series, combine colors with distinct line styles, markers, and direct labels or a legend. Do not assume that three chart colors cover every engineering chart; extend the data palette after the chart requirements are defined. Use semantic warning/error colors for documented thresholds only.

For Three.js / React Three Fiber, derive the viewer background from `--background` and selection highlighting from Cobalt. Formation, casing, drilling fluid and other engineering material colors require a separate domain legend; do not assign them meanings based solely on the brand palette. Chart-library choice and engineering color conventions remain open.

## 7. Implementation — shared CSS tokens

Import [tokens.css](../../packages/ui/src/styles/tokens.css) once in the web entry point. Apply `--background` and `--foreground` to the page. The root declares `color-scheme: only light` for native controls. Keep the appearance fixed without a theme switcher, preference storage or system color listeners. Electron loads the same build and should set `nativeTheme.themeSource = 'light'` before creating windows.

### Tailwind / shadcn integration

The stack does not yet specify the Tailwind major version. Keep the token stylesheet independent of it. If using Tailwind CSS v4, expose the CSS variables with `@theme inline` in the Tailwind entry stylesheet, for example:

```css
@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-primary-hover: var(--primary-hover);
  --color-primary-active: var(--primary-active);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-muted: var(--sidebar-muted);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-ring: var(--sidebar-ring);
  --color-success: var(--success);
  --color-success-surface: var(--success-surface);
  --color-warning: var(--warning);
  --color-warning-surface: var(--warning-surface);
  --color-error: var(--error);
  --color-error-surface: var(--error-surface);
  --color-info: var(--info);
  --color-info-surface: var(--info-surface);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
}
```

For Tailwind v3, map equivalent names to `var(--token)` in the Tailwind configuration instead. Do not wrap these complete color values in `hsl()` or `oklch()`. If the existing shadcn configuration assumes channel-only variables or opacity modifiers, adapt its mappings before use. Preserve non-color settings (radius, fonts, spacing, etc.).

Example component styling:

```tsx
<button
  className="bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed"
>
  New Report
</button>
```

For an actual component, keep the existing shadcn Button behavior and apply these classes in its variants. Avoid hard-coded `blue-*`, `stone-*`, or `gray-*` utilities in feature components. Charts and the 3D viewer should read the resolved CSS token values when needed.

## 8. Accessibility and validation

Target WCAG AA: at least 4.5:1 for ordinary text, 3:1 for large text and for required non-text UI boundaries/indicators against adjacent colors. Use a clearly visible keyboard focus indicator with an offset; verify it on both the component and the surrounding surface. Decorative separators do not need to be treated as control boundaries.

Selected contrast checks calculated from the proposed sRGB HEX values (rounded):

| Pair | Ratio |
| --- | ---: |
| Graphite text / Stone | 13.24:1 |
| White text / Cobalt | 7.44:1 |
| Cobalt text / Stone | 6.59:1 |
| Muted text / Stone | 5.26:1 |
| Muted text / White | 5.94:1 |
| Input border / Stone | 3.41:1 |

These are spot checks, not a full accessibility audit. Test all actual component states, disabled/selected/hover combinations, focus indicators, dialogs, chart labels and semantic statuses in the browser and Electron. Keep text labels and icons for state changes and never interpret mud-property values using color alone.

## 9. Decisions and points to check

- **Working direction:** Stone / Graphite / Cobalt, based on the latest dashboard mockup.
- **Proposed:** exact supporting tones, status mappings and shared CSS token names.
- Confirm the three HEX anchors against the desired appearance; the rendered mockup is not an exact reproduction of them.
- Confirm the installed Tailwind/shadcn versions and existing stylesheet structure before integrating the Tailwind mappings.
- Validate real dashboard, dialog, dense data-entry forms, tables, navigation states and chart contrast; confirm engineering-specific colors separately.
