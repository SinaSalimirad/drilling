# Database Design

Daily Drilling & Mud Report (DDR/DMR) · Version 0.1 · Initial implementation scope · Owner: Sina

This document defines the selected database architecture decisions for the first implementation. It specifies required behavior, not a complete physical database schema. Decision IDs are preserved from the architecture discussions; gaps are intentional.

## Decision index

| ID | Decision |
| --- | --- |
| DB-001 | Historical Snapshot |
| DB-002 | Full History + Restore |
| DB-003 | Selective Bitemporal |
| DB-004 | Version References + Snapshots |
| DB-005 | Soft Delete |
| DB-006 | Every Saved Change Versioning |
| DB-007 | Finalization Boundary |
| DB-008 | Pessimistic Locking |
| DB-010 | Centralized Versioning Engine |
| DB-011 | Selective Audit Trail |
| DB-013 | User-controlled Cascade |
| DB-013.1 | Impact Preview + Confirmation |
| DB-013.3 | Atomic Cascade |
| DB-013.4 | Scoped Multi-record Locking |

## DB-001 — Historical Snapshot

- Historical reports must retain the information used when they were recorded.
- Changes to master data must not silently change historical reports or their calculated results.
- Example: consumption of 100 bags at a recorded unit price of 15 remains a cost of 1,500, even if the current product price becomes 18.

## DB-002 — Full History + Restore

- Preserve the complete historical state of versioned business records, including the actor and time of changes.
- Support viewing previous versions, comparing versions, and querying historical state as of a given time.
- Restoring an earlier version must create a new version, not overwrite or delete historical versions.
- Historical business data must not be modified in place.

## DB-003 — Selective Bitemporal

- Track system/recording time for all versioned business entities.
- Track valid/effective time separately only for domains where the real-world effective date matters.
- A backdated correction must preserve the distinction between when information was effective and when the system learned about it.
- The exact entity coverage, temporal interval representation and correction rules remain open.

## DB-004 — Version References + Snapshots

- Distinguish stable entity identity, historical version identity and document snapshot values.
- Reference the specific historical versions used by a report rather than relying solely on current master data.
- Preserve snapshot values necessary to reproduce the document and its recorded calculations.
- Capture and validate version references and snapshot values consistently within the same transaction.
- This decision does not prescribe a physical version storage strategy.

## DB-005 — Soft Delete

- Business records that support deletion must be logically deleted rather than physically removed during ordinary application operations.
- Record deletion time, actor and reason where applicable; suggested metadata: `deleted_at`, `deleted_by`, `deletion_reason`.
- Exclude deleted records from normal active-record queries while keeping their history accessible to authorized users.
- Deletion and restoration must themselves be versioned.
- Retention, privacy erasure, and correction policies for transaction-like records remain outside this decision.

## DB-006 — Every Saved Change Versioning

- Each successful save containing a real business-data change must produce a new version.
- For a report, the resulting version must represent a complete, consistent logical state, including its dependent sections.
- A single save affecting multiple sections must produce a coherent report version.
- No-op saves and rolled-back operations must not create committed business versions.
- Unsaved UI edits do not create versions.
- The physical representation of a complete logical version is not specified here.

## DB-007 — Finalization Boundary

This supersedes the earlier assumption that daily reports are individually finalized and locked at the end of each day.

- Daily reports remain editable during ordinary project operations, subject to normal authorization and edit locks.
- Finalization is a checkpoint associated with verified recap information, not a required daily report action.
- Finalizing a recap must preserve its historical information without locking its source daily reports.
- A later report edit must not silently rewrite an already finalized recap.
- Project completion/finalization and its locking rules are not specified for the initial implementation.
- The separate recap regeneration feature is outside the selected implementation scope.

## DB-008 — Pessimistic Locking

- Only one editing session may hold an active edit lock for a business record at a time; other sessions may view it.
- Manage human-duration edit locks at the application level rather than keeping a database transaction open while a user edits a form.
- Validate lock ownership, expiry and the expected record version when persisting a change, within the write transaction.
- Provide safe acquisition, renewal, expiry and release of locks. An expired or replaced lock must not permit a stale write.
- Exact lease duration and heartbeat interval are implementation decisions, not confirmed values.

## DB-010 — Centralized Versioning Engine

- Implement shared TypeScript versioning infrastructure in `packages/db`, rather than duplicating version lifecycle logic in each backend service.
- The engine manages creation, updates, soft deletion, restoration and history operations through a common interface.
- Domain services retain responsibility for business rules, permissions and engineering calculations.
- Use database transactions and normal integrity constraints; version creation is application-driven, not dependent on automatic version-creation triggers.
- Business mutation paths must use the shared versioning infrastructure. Test that failed writes do not leave incomplete history.
- The exact adapter interface and physical version table layout remain open.

## DB-011 — Selective Audit Trail

- Version history is the source of historical business-data states.
- A central audit trail records selected important business and security events, including relevant actor, action, outcome, time and version references where applicable.
- Do not duplicate full historical data in audit records when version references are sufficient.
- Record successful mutation-related audit events in the same transaction as the mutation.
- Record relevant failed/security events independently when necessary so that a business transaction rollback does not erase the failure record.
- Exclude passwords, tokens and other secrets from audit payloads. Validate that any recorded version reference belongs to the intended entity.
- The final audited event catalogue and retention policy remain open.

## DB-013 — User-controlled Cascade

When a historical report edit affects subsequent reports, offer the user two scopes:

| Scope | Behavior |
| --- | --- |
| Update this report only | Save the source report; leave dependent reports unchanged. |
| Update all dependent reports | Calculate the impact on actual dependent reports, show a preview, and apply the confirmed changes. |

- Never silently propagate a historical correction to other reports without user approval.
- Only reports actually affected by the correction are included in a cascade; chronological ordering alone is not sufficient to establish dependency.
- For example, an inventory consumption correction can change the opening and closing balances of subsequent reports.
- Previously recorded report versions and finalized recap snapshots must remain intact.

### DB-013.1 — Impact Preview + Confirmation

- Before applying a cascade, identify direct and indirect dependencies and calculate the proposed changes without mutating report data.
- Display affected reports and the relevant before/after values to the user.
- Apply changes only after explicit confirmation. Cancelling the preview must not save the cascade.
- Revalidate the execution plan, source and dependent versions, dependency set, authorization and relevant locks before execution.
- If the plan is stale or its impact changes, produce an updated preview and require confirmation again.

### DB-013.3 — Atomic Cascade

- Apply the source report change and every confirmed dependent report change in one database transaction.
- Create new versions for changed reports using the shared versioning engine.
- Include associated version references and successful mutation audit records in the same transaction.
- If any required change fails, roll back the entire operation, including the source report change.
- A failed cascade must leave no committed business versions or partially updated report chain.

### DB-013.4 — Scoped Multi-record Locking

- The preview must not reserve edit locks on all dependent reports while the user is reviewing it.
- At confirmation/execution, acquire the locks needed for the source and all affected reports before mutating any of them.
- Respect existing edit locks. If a required report is actively locked by another session, block the whole cascade rather than skip it or override the lock.
- Keep unrelated reports available for editing.
- Release cascade-specific locks after success or failure, without releasing unrelated user locks.
- Revalidate the plan and lock ownership during execution to avoid races between preview and commit.

## Initial implementation acceptance checks

| Scenario | Expected result |
| --- | --- |
| Master data price changes | Historical report totals remain unchanged. |
| Successful changed save | A complete logical version is available. |
| No-op or failed save | No new committed business version. |
| Restore an older version | New version created; previous history preserved. |
| Soft delete and restore | Record visibility changes; identity and history survive. |
| Backdated correction in a temporal domain | Effective time and recording time remain distinguishable. |
| Second editing session attempts a write | Rejected unless it holds a valid edit lock. |
| Finalized recap source report changes | Historical recap remains unchanged. |
| Source-only update | Dependent reports remain unchanged. |
| Cascade preview or cancellation | No cascade business-data mutations. |
| Dependency changes after preview | Re-preview and confirmation required. |
| Cascade encounters a conflicting lock | No cascade changes committed. |
| Cascade fails midway | Source and dependent changes all rolled back. |
| Cascade succeeds | All confirmed changes are versioned and committed together. |

## Deferred decisions and features

The following are intentionally excluded from the initial implementation scope. Deferral is not a rejection of earlier decisions.

- DB-009 — Dedicated Version Tables: physical version storage strategy.
- DB-012 — Immutable Structural Sharing: physical reuse of unchanged sections.
- DB-013.2 — Recap Snapshot + Regeneration: separate recap regeneration workflow; the historical stability rule in DB-007 still applies.
- DB-013.5 — Undo Cascade.
- DB-013.6 — Dependency Boundaries: exact field-level dependency rules.
- DB-013.7 — Unresolved Discrepancies: handling and surfacing inconsistencies after source-only updates.
- Calculation versioning, project finalization, offline synchronization, and other open architecture topics.

## Implementation boundary

This document is an architecture rule set, not a tested implementation or a finalized schema. Before implementing a versioned entity, define the minimum physical storage and constraints required to satisfy its historical behavior. Before enabling cascade for a particular calculation, define and test that calculation's actual dependencies. Do not treat unspecified storage or domain policies as approved decisions.
