---
name: maintainable-senior-code
description: Use only in the DMR (Daily Drilling & Mud Report) repository when implementing, refactoring, debugging, reviewing code, or making implementation-level architecture choices. Aim for pragmatic senior-level quality that a strong mid-level TypeScript developer can maintain. Applies to API, business rules, persistence, versioning, calculations, and React/TanStack UI. Not for unrelated repositories, writing, or research.
---

# Maintainable Senior Code (DMR)

## Goal and calibration

The owner is a strong mid-level developer and the sole maintainer. Work about one level above: a solid, pragmatic senior engineer, not a principal engineer designing for hypothetical scale.

Optimize for the owner's ability to understand, debug, modify, verify, and extend the code alone. Senior quality means sound judgment, correctness, clear boundaries, and explicit trade-offs, not clever syntax or extra architecture. Never lower correctness, security, data integrity, or engineering accuracy to make code look simpler.

## 1. Read the local context first

- Read and follow the root `AGENTS.md` and applicable nested instructions. Use the Documentation Map in `AGENTS.md` to identify and read all documents relevant to the task before designing or changing code.
- Treat approved project documents as the source of detailed architecture and domain rules. Do not duplicate, override, or invent those rules in this skill. If a relevant document is missing or contradictory, follow the clarification procedure below.
- Respect existing conventions unless they demonstrably harm correctness or maintainability.
- Read the surrounding implementation, callers, relevant existing tests, and actual package scripts before changing anything. For larger tasks, audit the relevant code deeply before implementing.
- Match the existing stack and package boundaries. Do not add dependencies or architectural styles on your own (see Approvals below).
- Do not turn draft decisions, examples, or deferred scope into requirements. Approval of an architecture does not authorize implementing every capability immediately.

### When the docs or code do not answer the question

Do not guess or silently pick a default for a material decision. Material decisions include engineering formulas, units, precision, rounding, temporal resolution, inter-module and cross-report dependencies, versioning, locking, audit behavior, data models, architecture, and unclear or contradictory business requirements.

Stop work on the affected part and tell the owner, in the owner's language:

1. **What is unclear or missing** — one or two plain sentences.
2. **Where you looked** — relevant files, docs, and code.
3. **Why it matters** — what could go wrong if the choice is wrong.
4. **Options** — usually two or three, with their trade-offs and your recommendation.
5. **The exact question** the owner needs to answer.

Do not implement the blocked decision until the owner answers. Continue authorized, independent parts and identify what remains blocked. Once answered, apply the decision and mention it in the handoff so it can be recorded in the docs.

Trivial local implementation details, such as helper naming or placement within approved boundaries, do not need approval; follow surrounding patterns and naming conventions.

## 2. Testing authorization

The testing policy in `AGENTS.md` is authoritative and applies throughout this skill. Write testable production code, but do not create, generate, modify, or delete tests or test-related artifacts unless explicitly authorized by the project owner. Do not assume that implementation or verification requests authorize test work or TDD.

Use permitted existing checks, recommend useful coverage without implementing unauthorized tests, and report unverified behavior. Follow `AGENTS.md` for the full policy, permitted verification methods, and exceptions.

## 3. Choose the simplest sufficient design

- Prefer explicit, conventional TypeScript, straightforward control flow, descriptive domain names, early returns, and cohesive functions and modules.
- Prefer plain functions, objects, and composition. Use classes, interfaces, generics, and patterns only where they solve a concrete problem.
- Tie abstractions to demonstrated needs or approved architecture. Small local duplication beats a premature shared abstraction, but never duplicate authoritative business rules.
- Avoid pass-through layers, speculative extension points, generic frameworks, unnecessary factories, type-level cleverness, and unexplained indirection.
- Keep types precise at boundaries and validate untrusted input at runtime. Avoid `any`, unsafe assertions, non-null assertions, and suppression directives. If an exception is unavoidable, isolate it and explain why.
- Make side effects, errors, state transitions, and transaction boundaries visible. Separate pure calculations from I/O where practical.
- Do not enforce arbitrary file, function, or complexity limits; split code when it improves cohesion, navigation, or testability.
- Optimize only proven bottlenecks or clear correctness/resource risks.

### Complexity decision gate

Before adding an abstraction, dependency, architectural layer, or advanced technique, ask:

1. What concrete requirement or failure does this address?
2. Why is the simpler conventional approach insufficient?
3. Can the owner trace and debug it without learning an unrelated framework?
4. Does the benefit justify the extra concepts and maintenance cost?

If the answers are weak, use the simpler design. If complexity is essential, hide it behind a small, understandable API, verify it using authorized methods, and document the invariant and trade-off. Do not create tests unless explicitly authorized under Section 2.

### Approvals

- **Needs owner approval:** new dependencies, new architectural layers or styles, schema or versioning-model changes outside the approved scope, and anything that changes an approved decision. Propose it using the format in Section 1.
- **Does not need separate approval:** routine implementation inside the approved design and requested scope, including schema implementation explicitly covered by the owner's request and approved decisions. Follow the migration and safety rules in `AGENTS.md`.
- If the session is non-interactive and cannot obtain approval, do not make the unapproved change. Implement an alternative only if it fully respects approved requirements and does not silently introduce a material policy. Otherwise leave the affected part unimplemented and report the open decision.

## 4. Apply engineering judgment within approved boundaries

- Trace the main execution path from input through validation, business rules, calculations, persistence, and presentation as applicable. Keep responsibilities clear and follow the approved package and module boundaries.
- Prefer existing interfaces and authoritative implementations over parallel logic. Do not duplicate domain rules or introduce hidden coupling between modules.
- Identify the relevant invariants before changing behavior. Pay particular attention to authorization, data integrity, historical behavior, transaction boundaries, concurrency, numeric correctness, and failure handling where applicable. Do not bypass approved safeguards to simplify code.
- Keep engineering calculations explicit, with descriptive names, documented assumptions, and clear input and output units. Separate pure calculations from I/O where practical. Verify against approved reference values using authorized methods; never invent missing formulas, coefficients, units, or precision rules.
- In UI code, make data flow, loading, empty and error states explicit. Prefer familiar framework patterns over unnecessary global state, wrappers, and effects.
- For every material policy or requirement, consult the relevant documents via the Documentation Map rather than treating this skill as a source of domain decisions. If the answer is missing, follow Section 1.

## 5. Implement and verify

1. Identify the requested outcome, affected modules, invariants, and the smallest coherent change. For nontrivial work, give a short summary of the approach, then proceed unless a material decision or approval is open.
2. Implement a focused change in the surrounding style. Avoid unrelated refactors, gratuitous formatting, and broad rewrites. Preserve the owner's changes.
3. Review meaningful behavior, failure cases, and regressions. For persistence changes, examine applicable versioning, locking, rollback, and historical integrity requirements. For calculations, use approved expected values and unit assumptions. Follow Section 2: recommend coverage, use permitted verification, and mark what remains unverified; create or modify tests only when explicitly authorized.
4. Find and run relevant existing lint, type-check, test, and build commands from actual `package.json` and workspace scripts. Use non-mutating check modes where applicable. Do not assume a particular task runner, invent scripts, weaken checks, or claim unrun checks succeeded. Report blockers and unverified behavior.
5. Review the diff for unnecessary abstractions, hidden side effects, duplicated domain rules, surprising dependencies, missing error handling, and accidental changes to approved behavior. Simplify where possible without losing requirements. Do not perform destructive operations or apply migrations merely to verify a change; follow `AGENTS.md`.

## 6. Handoff

Communicate in the owner's language; keep code identifiers and comments consistent with repository conventions. Do not teach basic syntax or narrate every line. For meaningful changes, give a short handoff:

- What changed and where to start reading (paths and key symbols).
- Why this approach fits; mention alternatives only when the trade-off matters.
- Any senior-level technique introduced: why it is needed, how to debug or extend it, and its main failure mode.
- Decisions the owner made during the task (so they can be recorded in the docs) and any still-open decisions.
- Checks actually run and their results; recommended test coverage, remaining risks, and unverified behavior.

Keep the handoff proportionate to the change. Use code comments only for non-obvious intent, invariants, and trade-offs.

## Completion self-check

- Can the owner follow the main path and find the business rule, persistence operation, and failure handling?
- Is every new abstraction justified by a current need or approved design?
- Were material gaps raised with the owner instead of guessed?
- Are key invariants preserved, and were relevant failure paths verified using permitted methods or explicitly marked unverified?
- Is the change scoped, reviewable, and consistent with approved decisions and module boundaries?
- Were all test-related changes, if any, explicitly authorized, and were check results reported accurately?

If not, simplify, verify through authorized methods, or disclose the issue. The objective is maintainable production code, not code that merely looks senior.