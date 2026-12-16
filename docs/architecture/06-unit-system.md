# Measurement and Unit System Architecture

Daily Drilling & Mud Report (DDR/DMR) · Approved architectural direction · Initial implementation guidance

This document records the owner-approved unit-system decisions. Read it alongside `AGENTS.md`, `04-database-design.md`, `05-schema-and-validation.md`, the repository's folder structure guidance, and the `maintainable-senior-code` skill. It defines behavior and boundaries, not a finalized schema, engineering unit catalog, or implementation authorization.

## Decision log

| ID | Approved decision |
| --- | --- |
| UM-001 | Dual Representation Storage |
| UM-002 | Oilfield Canonical Units |
| UM-003 | Static TypeScript Registry |
| UM-004 | Custom Conversion Engine |
| UM-005 | Project & Well Unit Inheritance |
| UM-005.1 | Partial & Full Override |
| UM-005.2 | Module-level Unit Inheritance |
| UM-006 | Mixed Unit Configuration |
| UM-007 | Oilfield-only Formulas |
| UM-008 | Full Calculation Precision + Configurable Display |
| UM-009 | Branded Unit Types + Runtime Validation |
| UM-010 | Historical Snapshot + Dynamic Display |
| UM-011 | Integrated Unit Experience |
| UM-012 | Dedicated Units Package |

## Core terminology

| Concept | Meaning |
| --- | --- |
| Quantity | A measurement kind, such as length, pressure, or density. |
| Unit | A defined measurement unit with a stable identity and conversion relationship. |
| Unit system / preset | A mapping of supported quantities or preference keys to default units. |
| Original value and unit | The numeric measurement and unit actually committed by the user. |
| Canonical value and unit | The normalized measurement in the fixed internal unit for its quantity. |
| Effective preferences | The resolved unit and display-precision settings for a scope. |
| Display unit | The unit currently used to present a measurement; it need not match its original unit. |
| Historical unit snapshot | Effective unit settings and display precision associated with a recorded report version. |

Unit definitions, input units, calculation units, and presentation preferences are separate concerns. A unit-system selection must never redefine the physical meaning of a measurement.

## UM-001 — Dual Representation Storage

- Preserve the original numeric value and original unit of each applicable committed measurement.
- Also persist the canonical numeric representation for calculations, comparison, sorting, aggregation, and queries.
- Treat the original value/unit pair as the source measurement. Derive canonical values on the server using the approved registry and conversion engine; do not trust a client-supplied canonical value.
- Persist both representations, associated historical information, and any required version references atomically in the same transaction. Reject inconsistent or invalid measurements.
- Preserve both representations in the logical version history. Do not silently rewrite old values to reflect new conversion definitions or preferences.
- Changing only a display unit must not change the stored original or canonical measurement.

Illustrative data shape (not an approved column layout):

```ts
{
  depth_original_value: 3048,
  depth_original_unit: "m",
  depth_canonical_value: 10000,
}
```

The canonical unit is defined by the quantity's approved registry entry. The physical storage layout, nullability rules, and numeric SQL types must be defined per feature. Missing, null, and zero must remain distinguishable as required by the contract; do not fabricate measurements from empty input.

## UM-002 — Oilfield Canonical Units

Use oilfield / field units as the internal canonical system for engineering measurements. A quantity has one fixed canonical unit, independent of user preferences, project, well, module, or report display mode. Units not covered by an established oilfield convention require an explicit domain decision.

The following are candidate conventions for review, not the approved complete unit catalog:

| Quantity | Candidate canonical unit |
| --- | --- |
| Depth / length | ft |
| Diameter | in |
| Mud density | ppg |
| Volume | bbl |
| Pressure | psi |
| Pressure gradient | psi/ft |
| Temperature | °F |
| Mass | lb |
| Flow rate | US gal/min |
| Dynamic viscosity | cP |
| Kinematic viscosity | cSt |
| Product concentration | lb/bbl |
| Rate of penetration | ft/h |
| Capacity per length | bbl/ft |
| Force | lbf |
| Torque | lbf·ft |

Do not infer that every oilfield formula uses exactly the canonical unit of each input. A formula may require another explicitly defined oilfield unit. Distinguish units with similar symbols or different physical meanings (for example US versus imperial gallons, mass versus force, and absolute temperature versus temperature differences). Verify engineering definitions before implementing them. Canonical unit changes are controlled data/architecture changes, not preference updates.

## UM-003 — Static TypeScript Registry

- Keep supported quantity definitions, stable unit identifiers, symbols, canonical unit mappings, conversion definitions, and built-in presets in a shared static TypeScript registry.
- The registry is the source of truth for standard definitions. Do not duplicate its factors in application code, forms, contracts, or engineering formulas.
- Add new standard units and presets through reviewed source changes. Do not allow runtime edits to scientific definitions or arbitrary user-defined conversion factors.
- Keep identifiers distinct from display labels and symbols. Preserve persisted identifiers and historical interpretation when definitions evolve.
- Associate conversion definitions with their scientific or engineering references. Do not invent factors or silently change their meaning.
- Persist preferences as selections of supported units, not copies of mutable scientific definitions. The conversion engine must not need a database or network request to convert supported units.

The registry's detailed structure, stable identifier convention, approved sources, and definition-version retention mechanism are open implementation decisions.

## UM-004 — Custom Conversion Engine

Implement a small, pure TypeScript conversion engine using the static registry. Do not introduce an external unit-conversion library.

- Support linear conversions (scale) and affine conversions (scale and offset) as needed by supported quantities. Use the inverse relationship when converting out of the canonical unit.
- Normalize through the quantity's canonical representation rather than maintaining a separate conversion function for every source/target pair.
- Reject unknown or incompatible unit identifiers, non-finite numeric values, and invalid conversion results. An incompatible quantity must not be converted simply because its unit has a similar dimension or symbol.
- Treat absolute temperature and temperature differences separately. Do not model a physical formula requiring additional context as a simple unit conversion.
- Keep conversion independent of rounding for display, persistence, framework code, network access, and UI state.
- Use readable functions, not a class hierarchy, plugin framework, or generic dimensional algebra engine.

Suggested public operations (names and signatures are illustrative): `convert`, `toCanonical`, `fromCanonical`, and `isCompatible`.

## UM-005, UM-005.1, UM-005.2 — Scoped preferences and inheritance

Persistent unit settings follow exactly three domain scopes: **Project → Well → Module**. A module is a supported functional area of a specific well, such as Pressure or Hydraulics. User-level and report-level persistent preference hierarchies are not part of this decision.

| Scope | Behavior |
| --- | --- |
| Project | Owns the base unit configuration. |
| Well | Inherits from its project unless overridden or detached. |
| Module | Inherits from its well's effective configuration unless overridden or detached. |

For each applicable unit preference, resolve the nearest explicit setting, otherwise inherit from the parent. Inheritance is dynamic: changes to an ancestor affect only descendants and preference keys that still inherit from that ancestor.

Both wells and modules support these behaviors:

- **Inherited:** use the effective settings of the immediate parent.
- **Partial override:** store explicit choices only for selected keys; other keys continue to inherit dynamically.
- **Detached:** retain a complete independent configuration for the scope, initially based on its effective configuration. Subsequent ancestor changes do not replace that configuration.
- **Reset:** return to the immediate parent's effective settings. In partial mode, resetting an individual key removes its override.

A well override must not modify the project or sibling wells. A module override must not modify its well, project, sibling modules, or modules in other wells. A detached well may still have modules that inherit from it. Module settings should expose only relevant supported preferences.

Example: the project uses `psi` for pressure. Well A inherits it, but its Pressure module overrides it to `bar`. Changing that module affects only that module. A sibling module in Well A and Well B continue to resolve their own settings. Changing the project pressure unit later affects inheriting keys, not the explicit `bar` override.

Illustrative partial-override logic:

```ts
const effectiveWellUnits = { ...projectUnits, ...wellOverrides };
const effectiveModuleUnits = { ...effectiveWellUnits, ...moduleOverrides };
```

This example does not model detachment, validation, or nested precision settings. Use a simple pure preference resolver; avoid building a general-purpose inheritance framework. Display precision follows the same scope hierarchy. Stable preference keys, module identifiers, storage design, behavior for new keys in a detached configuration, and exact reset/preset commands remain to be specified.

## UM-006 — Mixed Unit Configuration

Initially provide Oilfield, SI, and US Customary presets, with support for additional presets in future releases. Presets are default selections, not restrictions on the units available to the user.

Custom means a mixture of supported units, regardless of which preset normally uses them. For example, a user may select depth in meters, diameter in inches, mud density in ppg, pressure in psi, and volume in liters in the same configuration. Each choice must be compatible with its quantity and supported by the registry.

- Custom configurations may be used at project, well, and relevant module scopes.
- Custom does not mean defining new units, symbols, conversion factors, or formulas at runtime.
- Named reusable profiles, profile sharing, and import/export of configuration profiles were not approved. Do not implement them speculatively. Exporting reports in chosen units is a separate approved UI capability.
- Custom settings never change canonical storage or formula-unit requirements.

## UM-007 — Oilfield-only Formulas

Engineering formulas in `packages/calculations` operate on oilfield units, regardless of original input units or active display preferences.

- Specify the exact required unit of every formula input and output, its reference, assumptions, and coefficients.
- Convert validated measurements to the formula's required oilfield units before calling the formula. Normalize a result to its canonical oilfield unit if the formula returns a different oilfield unit.
- Use pure functions. Do not read project, well, module, UI, database, or network state from formula bodies.
- Keep conversion at explicit boundaries; do not pass raw user-entered numbers of unknown units into a formula.
- When the scientific reference uses SI, derive and verify the equivalent oilfield formula and its coefficients before implementation. Do not guess coefficients or merely relabel SI values.
- Display or export conversion occurs after calculation. Never feed formatted or rounded display values back into engineering formulas.

Conceptual flow: validated input → required oilfield units → formula → canonical result → optional display conversion. The actual engineering formula catalog, reference validation, and dependency rules remain separate domain work.

## UM-008 — Full Calculation Precision + Configurable Display

Follow SV-007 in `05-schema-and-validation.md`.

| Boundary | Policy |
| --- | --- |
| Original input | Preserve the accepted numeric measurement and unit. |
| Conversion and calculation | Use available numeric precision; no unnecessary intermediate rounding. |
| Storage | Explicit field-specific range, scale, precision, and accepted rounding rules. |
| UI / report / export | Explicit presentation precision, separate from engineering values. |

Use JavaScript `number` for ordinary engineering calculations, integers for discrete counts, and approved exact decimal representations for financial or other precision-critical values. Full precision means the precision available in the chosen representation, not arbitrary mathematical precision. Reject non-finite values and validate storage limits before writing; do not silently depend on SQL rounding.

Display precision is configurable at project, well, and module levels with the same inheritance and override semantics. Convert from the authoritative unrounded measurement representation, not from formatted text or a previously rounded display. Formatting must not mutate persisted values or change calculations. Retain appropriate precision metadata in historical snapshots.

Exact scales, significant-digit rules, display defaults, rounding modes, numeric representations for sensitive fields, and tolerances remain open. No decimal library is selected by this document. Preserving the numeric original does not by itself require retaining its exact typed textual formatting.

## UM-009 — Branded Unit Types + Runtime Validation

Use lightweight TypeScript branded numbers for engineering formula inputs and outputs, together with runtime validation at untrusted boundaries.

```ts
// Illustrative types only; actual identifiers come from the registry.
type UnitValue<U extends string> = number & { readonly __unit: U };
type Feet = UnitValue<"ft">;
type PPG = UnitValue<"ppg">;
type PSI = UnitValue<"psi">;
```

- Derive supported unit identifiers from the registry rather than maintaining a separate handwritten list. Restrict brand construction to controlled, validated conversion or domain-result paths.
- Do not use arbitrary type assertions to bypass unit safety. Brands are erased at runtime and cannot validate JSON, database records, or user input by themselves.
- Keep shared Zod measurement contracts in `packages/contracts`; use registry-backed checks for quantity/unit compatibility, finite values, and applicable input constraints. Use explicit domain checks for state-dependent or physical rules.
- Keep value/unit information at external data boundaries. Internally, formulas use branded numeric values rather than requiring measurement objects throughout arithmetic.
- Validate persisted or deserialized values as appropriate before reconstructing branded values. Arithmetic results must only acquire a brand when their output-unit semantics are established.
- Follow the layered validation and centralized error direction in `05-schema-and-validation.md`. Do not introduce a separate unit error framework or dimensional-analysis framework.

## UM-010 — Historical Snapshot + Dynamic Display

Each saved report version must retain the effective unit and display-precision settings used to record it, including relevant module-level settings. Preserve the original value/unit, canonical value, recorded results, and references or snapshots necessary to interpret them historically. Historical snapshots must not rely solely on mutable current project or well settings.

Support these report viewing modes:

| Mode | Behavior |
| --- | --- |
| As Recorded | Resolve display using the recorded version's historical settings. This is not necessarily the original unit of every individual measurement. |
| Current Well Units | Resolve display using current well settings and applicable module overrides. |
| Temporary Conversion | Present values in compatible units selected temporarily by the viewer. |

All three modes are read-only with respect to the report's stored data and history. Original measurement units remain separately identifiable. Changing project, well, or module preferences does not automatically create report versions or recalculate recorded results. Preference changes follow the applicable history rules of their own entities.

A successful authorized save that changes the original value, original unit, or other report business data creates a coherent new version through the centralized database versioning path. A change to the original unit can be a real stored change even when its physical magnitude is unchanged. No-op saves and temporary display changes do not create report versions. Respect applicable locks, authorization, transactions, restore and cascade rules from `04-database-design.md`.

Finalized recaps retain their recorded values, unit settings, and precision. Viewing or exporting in alternate units must not modify the finalized snapshot. Do not implement recap regeneration or other deferred database capabilities as part of this decision.

Changing a registry definition must not silently reinterpret history. The mechanism for retaining historical conversion definitions or equivalent reproducible data, default viewer mode, and snapshot behavior when editing/restoring an older report require further design. Preserve the historical guarantees regardless of the eventual physical storage strategy.

## UM-011 — Integrated Unit Experience

| Surface | Required behavior |
| --- | --- |
| Project / Well / Module settings | Select presets, compatible custom units, precision, inheritance, overrides, and reset as applicable. |
| Forms | Default to effective scope settings; permit a compatible unit choice for an individual measurement without altering scope settings. |
| Tables | Convert compatible columns for display; keep labels and values consistent. |
| Charts | Convert displayed series/axes with consistent labels and scales. |
| Report viewer | Historical, current, and temporary display modes. |
| Exports | Select presentation units and label exported values accurately; never overwrite source history. |
| Standalone converter | Convert supported quantities using the same engine, without modifying business records. |

Distinguish a display-only conversion, a conversion of an editable measurement that preserves its physical value, and reinterpreting a number in a different unit (which changes its physical value). Do not silently reinterpret a number when switching units. The final default selector behavior and exact UX for committing either change are not yet approved. Keep the actual original input pair intact during display-only operations.

A shared measurement input and formatting utilities are preferred where there is real reuse. Do not hard-code factors in UI components. Use the shared conversion engine for all surfaces, and introduce capabilities incrementally rather than building every surface in advance.

## UM-012 — Dedicated Units Package

Create a dedicated `packages/units` workspace as the shared, browser-safe, framework-independent TypeScript unit domain. Do not merge it into calculations or split it into multiple speculative packages.

| Workspace | Responsibility |
| --- | --- |
| `packages/units` | Static quantity/unit registry, canonical definitions, presets, conversion, branded types, compatibility, pure precision and preference-resolution logic. |
| `packages/calculations` | Pure oilfield engineering formulas; consumes unit types and utilities as needed. |
| `packages/contracts` | Shared Zod contracts and boundary validation; consumes registry/types from units. |
| `packages/db` | Server-only persistence of measurements, preference data, snapshots, and shared versioning infrastructure. |
| `packages/ui` | Reusable presentation and measurement-input components; consumes units as needed. |
| `apps/api` | Authoritative validation, conversion, domain orchestration, authorization, and transactional writes through db. |
| `apps/web` | Forms, settings, module integration, reports, charts, and display state. |
| `apps/desktop` | Reuse the web frontend; do not duplicate conversion logic. |

`packages/units` must not depend on React, Zod contracts, Drizzle, database drivers, Elysia, application code, or `packages/calculations`. Keep Zod in the contracts layer; pure registry and compatibility helpers belong in units. Avoid circular dependencies and avoid duplicating unit definitions in `packages/constants`.

Suggested internal layout (illustrative, not a required file list):

```text
packages/units/
  src/
    registry/
      length.ts
      pressure.ts
      density.ts
      volume.ts
      temperature.ts
    systems/
      oilfield.ts
      si.ts
      us-customary.ts
    types.ts
    convert.ts
    precision.ts
    preferences.ts
    index.ts
  package.json
  tsconfig.json
```

Inspect actual workspace configuration, naming and exports before creating the package. Use intentional package exports and workspace dependencies consistent with repository conventions. Create only the files needed for the current authorized feature.

## Implementation and verification guardrails

- Implement incrementally: registry and conversion foundation, one scoped measurement flow, then preferences, historical behavior, and additional UI surfaces as needed. This is a suggested sequencing, not approval to implement all features.
- Keep data fields in `snake_case` and TypeScript function/type naming consistent with the schema and validation document.
- For any feature, review the relevant scientific unit definitions, numeric bounds, conversion invariants, scope isolation, history, and failure handling before implementation. Do not invent domain rules.
- Acceptance behavior includes compatible conversion, rejection of incompatible/non-finite values, atomic original/canonical saves, no cross-scope override leakage, preservation of historical report/recap data, and no new report version for a display-only change.
- **Do not create or modify tests, fixtures, mocks, snapshots used by tests, test infrastructure, or testing dependencies without explicit owner authorization.** Existing tests, type checking, linting, and builds may be run using actual repository scripts. Report what was and was not verified. These acceptance behaviors do not authorize test creation.
- Do not add a dependency, run a migration, or change existing storage solely because this architecture document exists. Follow the scope and migration rules in the existing database and validation guidance.

## Open decisions and exclusions

The approved architecture does not finalize the full unit/quantity catalog or scientific factors; precise canonical mapping for every quantity; stable identifier and preference-key conventions; field-specific storage types and precision; rounding modes and tolerances; detailed module registry and override persistence; treatment of new keys after detachment; historical definition retention and old-version edit/restore behavior; exact public schemas, export format, UI defaults, or package file layout. Domain calculations, financial/currency policy, offline synchronization, and deferred database/versioning topics are not expanded here.

Do not implement runtime custom unit definitions, named reusable profiles, profile import/export, extra persistent preference scopes, or a generic unit/measurement framework without a new owner decision. Follow approved behavior, resolve material gaps with the owner, and keep the code maintainable and debuggable.
