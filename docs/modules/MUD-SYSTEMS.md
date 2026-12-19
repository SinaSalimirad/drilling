# Mud Systems & Mud Properties

DMR — Module Architecture | Proposed implementation baseline

## Decision authority and scope
MS-001–006 were explicitly selected by the owner. MS-007–015 are delegated architecture decisions. Detailed mud-test fields, engineering formulas, lifecycle transition rules and Excel parity require verification before implementation. This document does not claim that the Excel workbooks have been re-inspected.

## MS-001 — Well-owned Mud Systems
Each system belongs to exactly one Well within the organization and project scope. Wellbore changes do not change ownership. No automatic cross-well sharing.

## MS-002 — Base Type + System Classification
Support WBM and OBM engineering families. Optional classification describes the specialized system (e.g. KCl Polymer or Invert Emulsion). Use a validated descriptive classification initially rather than a configurable taxonomy. Do not silently classify SBM or other fluids as OBM. Base type determines applicable test fields; changing it after dependent records exist requires an explicit migration policy, not an ordinary edit.

## MS-003 — Engineering Identity
Required: name, base_type, introduction_date. Optional: classification, remarks. Identity is independent of measured properties, targets, volume and formulation. Stable identifiers are used for references. Introduction date is an operational date, not creation timestamp.

## MS-004 — Independent Concurrent Systems
Allow multiple independent systems per Well without artificial limits. Each owns its test records and operational history. Never automatically blend properties or volumes.

## MS-005 — Operational Lifecycle
Preparation, Circulating, Reserve, Suspended, Discontinued. Preserve historical records when discontinued. Soft deletion is separate from operational status. Owner-approved initial transitions: Preparation → Circulating; Circulating → Reserve, Suspended or Discontinued; Reserve → Circulating or Discontinued; Suspended → Circulating or Discontinued. Discontinued is terminal. Multiple systems may circulate concurrently. Deletion and base-type changes after dependent records exist are restricted; do not implement unsafe mutations.

## MS-006 — Date-effective State
Store effective date separately from recorded UTC time. Resolve the status effective on the requested operational date using visible historical versions. No status before introduction. No repeated daily status entry. Initial status must be explicitly supplied. Initially use one effective status per system/date; same-day corrections create recorded versions. Intraday transitions are deferred pending operational requirements.

## MS-007 — Independent Operational Status
No global uniqueness constraint on Circulating or Reserve. No primary/secondary flags. Explicitly select a system for calculations and data entry; reports may present multiple systems separately.

## MS-008 — Explicit Operational Transition
A status change is an explicit domain action with effective date and optional reason. Switching from one system to another may be represented by coordinated status changes in one transaction when requested. Never implicitly discontinue another system, transfer fluid, or change test ownership. Historical corrections follow MS-013. No dedicated switching engine until a real workflow requires it.

## MS-009 — Independent Sample Records
A Mud Test belongs to one Mud System and one operational date. Allow multiple samples per system/date with stable sample IDs; do not impose the Excel column count. Record sample time and source when available, optional depth with explicit unit and depth reference; optional wellbore context must belong to the same well. Do not infer wellbore from current selection on historical reads. Separate measured inputs from calculated outputs and target specifications. Missing values remain null, not zero. Exact-date retrieval is the default; no automatic carry-forward of tests. No implicit averaging or latest-sample selection for reports or calculations.

Candidate field groups (not a verified Excel mapping): sample metadata; density and temperature; funnel measurement and protocol; rheometer readings; gel strengths; filtration and filter cake; retort fractions; sand and MBT; WBM chemistry; OBM chemistry. Validate applicability by engineering family. Verify each field, unit, protocol, precision and formula against the reference before finalizing contracts. Preserve raw readings. PV/YP and other derived values use verified pure functions; do not fabricate results from missing inputs. Solids Analysis and Salt & Brine remain separate calculation capabilities consuming explicit sample inputs.

Mud Property Specifications are separate date-effective target records, not measured sample values. Target ranges and applicability require their own approved field definitions. Out-of-target measurements remain valid observations; distinguish warnings from invalid data.

## MS-010 — Date-effective Tank Association
Tank identity belongs to the future Tanks & Pits capability. Associate a tank with a system through an explicit time-effective assignment when that capability is implemented. No automatic assignment based on status. Do not assume one tank can contain multiple systems simultaneously or implement blending without an approved model. Do not create speculative tank tables in this phase.

## MS-011 — Explicit Material and Volume Integration
Inventory remains Well-owned and authoritative for material movements. Mud Volume Accounting owns fluid movements and balances. Neither is inferred from sample properties or status changes. Future links must reference actual source records and avoid double counting. Transfers between systems require explicit quantities, units and atomic source/destination changes. No automatic inventory consumption from a mud test. Do not implement future volume or formulation rules in this slice.

## MS-012 — Shared Unit System
Use packages/units and existing Project → Well → Module preference resolution. Store original measured value/unit and server-computed canonical value atomically. Use Oilfield canonical inputs for engineering calculations. Display preference changes do not rewrite history. Verify new quantities and conversion factors before adding them to the registry. Funnel protocols and rheometer readings are not interchangeable with dynamic viscosity. Distinguish absolute and differential temperature where applicable.

## MS-013 — Versioning and Controlled Propagation
Use existing shared versioning, audit and pessimistic edit locks. Every actual saved business change creates a complete logical version; no-op saves do not. Restore creates a new version. Historical corrections identify actual dependent records, show impact and require explicit scope confirmation. Revalidate dependencies and expected versions, acquire required locks, and commit all changes atomically or abort. No automatic rewrite of historical saved calculations or immutable Recap snapshots. If dependency handling is not implemented, block unsafe mutations rather than simulate success.

## MS-014 — Relational and Contract-first Backend
Use cohesive feature-based modules, not a generic engine. Proposed initial tables: mud_systems (identity and scope), mud_system_statuses (effective status), mud_tests (sample identity and applicable measurements). Choose concrete typed measurement columns or cohesive family-specific detail tables after field verification; avoid unvalidated EAV or arbitrary JSON payloads. Reuse shared history/audit/lock infrastructure. Enforce same-well and tenant references, valid dates, required fields and finite numeric inputs. Status effective-date uniqueness applies to current logical records, not historical versions. Keep recorded history queryable. Use additive migrations; do not apply without approval.

Proposed REST surface under /api/v1: GET/POST /wells/:well_id/mud-systems; GET/PATCH /mud-systems/:mud_system_id; GET/POST /mud-systems/:mud_system_id/statuses; GET/POST /mud-systems/:mud_system_id/tests; GET/PATCH /mud-tests/:mud_test_id. Follow existing version, restore and lock conventions. Operational date and recorded-as-of are distinct query modes. Historical reads are read-only. Contract-first Zod schemas in packages/contracts; Eden type-only API integration; server-owned tenant scope, authorization, merged-patch validation and atomic transactions. Endpoint names are proposed, subject to existing repository conventions.

## MS-015 — Integrated Mud Workspace
Light-only existing Ribbon shell and approved tokens. Mud Systems and Mud Properties are distinct commands in the Mud tab. Well and operational date are explicit context. Mud Systems: read-only register with name, family, classification, introduction date and resolved status; dialogs for create/edit/status changes; history access. Mud Properties: system selector, date, sample list and grouped read-only property table; add/edit sample dialog with family-specific fields and explicit units. Use TanStack Form for forms, TanStack Query for server state, Eden for transport, existing shadcn/ui components. No new dependencies. Display missing data as empty, not zero. Show loading, empty, error, lock conflict and historical read-only states. Never silently fall back to mock data. Separate sample/demo content from operational data. No unapproved palette changes.

## Implementation sequence
1. Inspect AGENTS.md, architecture docs, existing modules and exact Excel references. Produce field-level mapping with sheet/cell, units, inputs, formulas and unresolved semantics.
2. Implement persisted system identity and date-effective status, contracts, routes, locks/history and real UI.
3. Implement verified WBM/OBM sample schema and end-to-end sample workspace; preserve raw inputs and exact-date semantics.
4. Add verified pure engineering calculations and explicit target specifications after field/rule review.
5. Integrate report aggregation by Well/date/system with explicit sample identity and source versions. Do not invent a single representative sample policy.
6. Later integrate Solids Analysis, Salt & Brine, Tanks & Pits and Mud Volume Accounting using their own approved designs.

## Definition of done
Operational data must persist in PostgreSQL through the real UI/API and survive reload and restart. No frontend-only state counts as implementation. Verify scope, contracts, units, history, locks and error behavior. Run existing checks where available and report actual results. Do not create, modify or delete tests or test infrastructure without explicit owner request. Do not add dependencies, apply migrations, or change approved architectural decisions without approval. Update relevant module documentation and documentation map. Clearly report incomplete or blocked features.

## Open decisions and verification gates
Exact Excel field/formula mapping; detailed deletion eligibility; intraday status changes; classification vocabulary; sample source taxonomy and measurement protocols; representative sample policy for Daily Report; exact target specifications; tank assignment and volume transfer semantics; new unit registry quantities; actual historical dependency boundaries. The delegated defaults above are not evidence of Excel parity. No repository code, database or documentation has been modified by creating this file.
