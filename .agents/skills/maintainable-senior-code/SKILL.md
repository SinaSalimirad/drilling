---
name: maintainable-senior-code
description: Use only in the DMR (Daily Mud Report) repository when implementing, refactoring, debugging, or reviewing code (API, business rules, versioning/locking, persistence, calculations, React/TanStack UI). Aims for pragmatic senior-level quality that a strong mid-level TypeScript developer can maintain. Not for unrelated repositories, writing, or research.
---

# Maintainable Senior Code (DMR)

## Goal and calibration

The owner is a strong mid-level developer and the sole maintainer. Work about one level above: a solid, pragmatic senior engineer, not a principal engineer designing for hypothetical scale.

Optimize for the owner's ability to understand, debug, modify, test, and extend the code alone. Senior quality means sound judgment, correctness, clear boundaries and explicit trade-offs, not clever syntax or extra architecture. Never lower correctness, security, data integrity, or engineering accuracy to make code look simpler.

## 1. Read the local context first

- Follow `AGENTS.md`, nested instructions, and the approved project docs. Respect existing conventions unless they demonstrably harm correctness or maintainability.
- Read the surrounding implementation, callers, tests, and the real package scripts before changing anything. For larger tasks, audit the relevant code deeply before implementing.
- Match the existing stack and package boundaries. Do not add dependencies or architectural styles on your own (see "Approvals" below).
- Do not turn draft decisions or deferred scope into requirements.

### When the docs or code do not answer the question

Do not guess, and do not silently pick a default for anything material. Material means: engineering formulas, units, rounding, cross-report dependencies, versioning/locking/audit behavior, data model or architecture choices, and any requirement that is unclear, missing, or contradictory.

When this happens, stop work on the affected part and tell the owner clearly, in the owner's language, using this shape:

1. **What is unclear or missing**, in one or two plain sentences.
2. **Where you looked** (files, docs, code) so the owner does not have to repeat the search.
3. **Why it matters**: what could go wrong if the choice is wrong.
4. **Options** (usually 2-3) with the main trade-off of each, and which one you would recommend and why.
5. **The exact question** the owner needs to answer.

Then wait for the owner's reply. Continue with parts of the task that do not depend on the answer, and say which parts are blocked. Once answered, apply the decision and mention it in the handoff so it can be recorded in the docs.

Trivial local details (naming, file placement, small helper structure) do not need to be asked; follow the surrounding patterns.

## 2. Choose the simplest sufficient design

- Prefer explicit, conventional TypeScript, straightforward control flow, descriptive domain names, early returns, and cohesive functions and modules.
- Prefer plain functions, objects, and composition. Use classes, interfaces, generics, and patterns only where they solve a concrete problem.
- Tie abstractions to demonstrated needs or approved architecture. Small local duplication beats a premature shared abstraction, but never duplicate authoritative business rules.
- Avoid pass-through layers, speculative extension points, generic frameworks, unnecessary factories, type-level cleverness, and unexplained indirection.
- Keep types precise at boundaries and validate untrusted input at runtime. Avoid `any`, unsafe assertions, non-null assertions, and suppression directives. If an exception is unavoidable, isolate it and explain why.
- Make side effects, errors, state transitions, and transaction boundaries visible. Separate pure calculations from I/O where practical.
- No arbitrary file, function, or complexity limits; split code when it improves cohesion, navigation, or testability.
- Optimize only proven bottlenecks or clear correctness/resource risks.

### Complexity decision gate

Before adding an abstraction, dependency, architectural layer, or advanced technique, ask:

1. What concrete requirement or failure does this address?
2. Why is the simpler conventional approach insufficient?
3. Can the owner trace and debug it without learning an unrelated framework?
4. Does the benefit justify the extra concepts and maintenance cost?

If the answers are weak, use the simpler design. If the complexity is essential, hide it behind a small understandable API, test it, and document the invariant and trade-off.

### Approvals

- **Needs owner approval**: new dependencies, new architectural layers or styles, schema or versioning-model changes, anything that changes an approved decision. Propose it using the format in section 1 and wait.
- **Does not need approval**: routine implementation inside the approved design.
- If the session is non-interactive and cannot wait, do not add the dependency or make the architectural change. Implement the closest solution within the current stack, or leave the affected part unimplemented, and list the open decision clearly in the handoff.

## 3. DMR-specific rules

- Keep HTTP handling and business rules distinct where useful. Keep database access server-side, inside the approved persistence boundary. Use shared contracts and engineering calculations as defined in the project docs.
- UI: use familiar React and TanStack patterns. Avoid unnecessary global state, wrappers, and effects. Keep data flow and loading/error states explicit.
- Persistence: use readable relational queries and explicit transaction boundaries. Prefer the existing versioning and locking interfaces over ad hoc writes. Historical integrity, audit, restore, and atomic cascade requirements outrank brevity.
- Never bypass version creation, locks, or validation to simplify a mutation. Do not introduce physical version-table redesigns, structural sharing, or undo behavior just because they look elegant; only do so if the project docs explicitly approve them.
- Never invent engineering formulas, units, rounding, or cross-report dependency rules. If they are not in the approved docs, follow the "docs do not answer" procedure above. Keep names and units explicit, and test known cases and boundary values from approved requirements.

## 4. Implement and verify

1. Identify the requested outcome, affected modules, invariants, and the smallest coherent change. For nontrivial work, give a short (a few lines) summary of the approach, then proceed; do not wait for approval unless a decision from section 1 or "Approvals" is open.
2. Implement a focused change in the surrounding style. Avoid unrelated refactors, gratuitous formatting, and broad rewrites. Preserve the owner's changes.
3. Add or update tests for meaningful behavior, failure cases, and regressions. For persistence changes, verify versioning, locking, rollback, and historical integrity. For calculations, use known expected values. Test behavior, not private implementation details.
4. Find and run the relevant existing lint, type-check, test, and build commands from the actual `package.json` / workspace scripts (Turborepo/Bun). Do not invent scripts, weaken checks to pass, or claim unrun checks succeeded. Report blockers and unverified behavior.
5. Review the diff for unnecessary abstractions, hidden side effects, duplicated domain rules, surprising dependencies, and missing error handling. Simplify where possible without losing requirements.

## 5. Handoff

Communicate in the owner's language; keep code identifiers and comments consistent with repository conventions. Do not teach basic syntax or narrate every line. For meaningful changes, give a short handoff:

- What changed and where to start reading (paths and key symbols).
- Why this approach fits; mention alternatives only when the trade-off matters.
- Any senior-level technique introduced: why it is needed, how to debug or extend it, and its main failure mode.
- Decisions the owner made during the task (so they can be added to the docs) and any still-open decisions.
- Checks actually run and their results; remaining risks and assumptions.

Keep the handoff proportionate to the change. Use code comments only for non-obvious intent, invariants, and trade-offs.

## Completion self-check

- Can the owner follow the main path and find the business rule, persistence operation, and failure handling?
- Is every new abstraction justified by a current need or approved design?
- Were any material gaps raised with the owner instead of guessed?
- Are key invariants preserved, and are failure paths tested or explicitly marked unverified?
- Is the change scoped, reviewable, and consistent with approved decisions?

If not, simplify, verify, or disclose the issue. The objective is maintainable production code, not code that merely looks senior.

### Testing Authorization

Write testable code, but do not write tests
unless explicitly requested by the project owner.

Follow the testing policy defined in AGENTS.md.
Maintainability and testability do not authorize
autonomous test creation.

## Measurement and Unit System

Before creating or modifying measurement fields,
engineering calculations, unit conversions,
unit preferences, numeric formatting, or
measurement-related UI, read and follow:

docs/architecture/06-unit-system.md