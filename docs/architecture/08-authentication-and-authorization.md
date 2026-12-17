# Authentication and Authorization

Daily Drilling & Mud Report (DMR) — Architecture decision record.
Status: 11 approved architectural decisions; AUTH-009 deferred. Implementation details listed as open are not approved defaults.

This document defines identity ownership, authentication, session management, project access, authorization, tenant isolation, audit scope, and workspace responsibilities. It is not a physical database schema, a complete permission catalogue, or authorization to implement the entire authentication system immediately.

## Decision index

| ID | Decision | Status |
| --- | --- | --- |
| AUTH-001 | Single Organization User Ownership | Approved (revised) |
| AUTH-002 | Administrator-created Accounts | Approved |
| AUTH-003 | Username and Password | Approved |
| AUTH-004 | PostgreSQL-backed Server-side Sessions | Approved |
| AUTH-005 | RBAC with Individual Permission Overrides | Approved |
| AUTH-006 | Project Assignment Only | Approved |
| AUTH-007 | Built-in and Custom Roles with Static Permissions | Approved |
| AUTH-008 | Browser-based Desktop Login | Approved |
| AUTH-009 | Account Lifecycle and Recovery | Deferred |
| AUTH-010 | Application-level Tenant Isolation | Approved |
| AUTH-011 | Basic Authentication Audit | Approved |
| AUTH-012 | API-owned Authentication and Authorization | Approved |

## AUTH-001 — Single Organization User Ownership

- Every user belongs to exactly one organization. An organization can own many users.
- A user may be assigned to multiple projects within their own organization, but never to a project belonging to another organization.
- The earlier proposal for global identities with multiple organization memberships is superseded. Do not implement multi-organization membership or an organization switcher for ordinary users.
- A direct `organization_id` on the user is the suggested conceptual representation; the physical schema remains open.
- Do not infer a cross-organization administrator exception, account transfer workflow, or cross-organization sharing rule. These require explicit owner decisions.

This refines the organization ownership boundary in DM-001 of `07-domain-model.md`.

## AUTH-002 — Administrator-created Accounts

- Only an authorized administrator may create user accounts.
- No public self-registration or invitation-only registration workflow is required.
- Account provisioning and secure activation are distinct concerns. Creation does not imply unrestricted access to projects or automatic activation.
- The administrator must act within the permitted administrative scope. Do not allow an administrator to create users in another organization or grant unauthorized privileges.
- The first administrator bootstrap process, organization provisioning, exact administrative privileges, and account activation mechanism remain open.

## AUTH-003 — Username and Password

- Users authenticate with a username and password. Email is not required for login.
- The username is unique across the system, as established in the authentication-method discussion. It is not the organization authorization boundary.
- Store passwords only as secure password hashes; never store or log plaintext passwords or reversible password representations.
- Return only safe account information in API responses. Password hashes and other credentials are server-only.
- Login identifier normalization, password hashing algorithm and parameters, password policy, login throttling parameters, MFA, and SSO decisions remain open. No new authentication dependency is approved by this document.

## AUTH-004 — PostgreSQL-backed Server-side Sessions

- Maintain authoritative session state on the server, persisted in PostgreSQL.
- Clients hold only an opaque, unpredictable, confidential session credential. Do not use JWT access/refresh tokens for this approved session architecture.
- Validate the session on every protected request, including expiration and revocation. Session authentication alone does not authorize access to a resource.
- Support server-side session revocation and forced logout. A revoked session must not authorize subsequent protected requests.
- Resolve current access rights on the server; an existing session must not grant permissions that have been removed. Any caching must preserve this invariant.
- Web and Desktop share the same identity, session validation, and authorization model; their credentials and session instances need not be shared.
- Do not add Redis solely for session management.

Session lifetime, idle timeout, renewal/rotation, Remember Me, concurrent-device policy, credential storage format, session cleanup, and lock cleanup integration remain open. Choose secure mechanisms before implementation; do not assume unbounded sessions.

## AUTH-005 — RBAC with Individual Permission Overrides

- Roles provide a base set of permissions. Authorized administrators may configure individual permission overrides for a user within a project.
- The conceptual override states are `inherit` (use role permissions), `allow` (grant a permission), and `deny` (remove a permission). These are not a finalized enum or storage design.
- Evaluate permissions centrally against the actual resource and its organization/project ownership. Business code should check a permission rather than depend on a role display name.
- Use deny-by-default and least privilege. A missing grant is not an authorization grant. Overrides must never circumvent tenant isolation or project assignment requirements.
- Administrators must not be able to escalate their own privileges or grant privileges outside their authorized delegation scope.
- The number of roles per assignment, conflict resolution between multiple roles or overrides, exact allow/deny precedence, and administrative delegation rules require owner approval. Do not invent a policy engine or precedence algorithm.

## AUTH-006 — Project Assignment Only

Project assignment is the operational resource-access boundary within the user's organization.

- Assign a user to one or more specific projects in their organization. Organization ownership alone does not grant ordinary users access to all its projects.
- Roles and individual overrides are independent per project assignment.
- An assigned user can access all wells belonging to that project, subject to their effective operation permissions. New wells in the project follow the same rule.
- Do not require independent well or module assignments. Module-specific operations are controlled through permission keys, not separate scope hierarchies.
- Removing an assignment removes that project's access without deleting the user, their other assignments, or the historical records they created.
- Authorization must validate the actual parent project of a well or module record; an arbitrary project ID supplied by the client cannot establish ownership.
- The access model for organization-level administrative functions and shared organization resources remains open. Do not assume administrator roles automatically bypass project assignment.

Conceptual relationships (not a physical ERD):

```text
Organization 1 --- N User
Organization 1 --- N Project
User         1 --- N ProjectAssignment N --- 1 Project
Project      1 --- N Well

ProjectAssignment -> role association(s) and individual overrides
```

## AUTH-007 — Built-in and Custom Roles with Static Permissions

- Define the recognized permission identifiers in a static TypeScript registry maintained by developers.
- Provide protected built-in roles and administrator-managed custom roles.
- Custom roles are composed from existing recognized permissions. An administrator cannot create an executable permission that the software does not implement.
- Role and override administration must be authorized on the server. Never rely on UI controls alone to prevent unauthorized grants.
- Do not treat illustrative role names (Administrator, Mud Engineer, Viewer) or sample permission identifiers as an approved catalogue.
- Exact built-in roles, permission mappings, protection rules, custom role ownership/reuse, role assignment cardinality, role editing/deletion behavior, and privilege delegation are open.

## AUTH-008 — Browser-based Desktop Login

- Web users authenticate through the web login page using the shared backend and session system.
- Web session credentials are transported through secure HTTP-only cookies with appropriate cookie scope and CSRF protection.
- Electron initiates login through the system's external browser rather than collecting username/password in its renderer.
- On successful authentication, transfer a short-lived, single-use authorization code back to the initiating desktop application. Exchange the code for an opaque server-side session credential; do not send a password or reusable session credential through a callback URL.
- Keep the browser-to-desktop flow securely bound to the initiating request and intended client. Prevent code interception, replay and callback substitution. The exact protocol, callback mechanism and code-binding design are open and must be reviewed before implementation.
- Keep desktop credentials out of renderer JavaScript where practical and never store them in localStorage. Use a narrowly scoped main-process interface and secure credential handling. Do not disable Electron security protections to make the login flow work.
- Web and desktop requests use the same server-side session and authorization rules. Browser-based login does not introduce a JWT requirement or approve SSO implementation.

Exact callback transport, code exchange endpoint, secure persistence/Remember Me, IPC design, browser session reuse, logout coordination and offline behavior remain open. These requirements are security guardrails, not a completed desktop authentication protocol.

## AUTH-009 — Account Lifecycle and Recovery (Deferred)

The owner explicitly deferred this decision. No recovery mechanism or account lifecycle state model is approved. Do not implement administrator-assisted, self-service or hybrid recovery, activation state machines, or associated delivery mechanisms based on the earlier examples.

Before implementing account activation, password recovery, account suspension/disablement or reactivation, obtain the relevant owner decisions. Preserve the identity references needed by historical records. Do not invent temporary-password or recovery-code workflows.

## AUTH-010 — Application-level Tenant Isolation

- Enforce tenant isolation in the backend and data access layer. PostgreSQL RLS and database-per-organization deployment are not part of the approved initial architecture.
- Derive the organization context from the authenticated user on the server, never from an untrusted client-provided organization ID.
- Require a validated organization/project context for tenant-scoped data access. Centralize enforcement so that individual route authors do not need to remember an optional filter.
- Check resource ownership, project assignment, and effective operation permission for reads and writes, including list queries, nested resources, exports, report assembly, cross-module reads, historical versions, restores and cascade operations.
- Protect organization consistency in relationships, including user/project assignments, using server-side validation and appropriate relational constraints. Exact constraints and query interfaces are implementation decisions subject to review.
- Reject unauthorized or inconsistent identifiers. A valid session, guessed record ID, role name, UI visibility, or shared contract type is not proof of access.
- Revalidate authorization for sensitive mutations, including operations that execute after a preview. Follow the existing transactional, versioning, and edit-lock rules.
- Never permit a permission override to grant access outside the user's organization or an unassigned project.

Application-level isolation does not provide an independent RLS barrier against an incorrectly scoped query. Treat mandatory scoping, query review, and ownership checks as correctness and security requirements, not optional conventions.

## AUTH-011 — Basic Authentication Audit

The approved authentication audit event scope is limited to:

| Event | Included |
| --- | --- |
| Successful login | Yes |
| Failed login | Yes |
| Logout | Yes |
| Session revocation | Yes |
| Role or permission changes | Not required by this authentication audit decision |
| Project assignment changes | Not required by this authentication audit decision |
| Every resource read or authorization decision | Not required |

- Record sufficient safe metadata to identify the event, time, outcome, and actor/organization when known. Failed login events may not have an authenticated actor.
- Never log passwords, password hashes, session credentials, authorization codes or recovery secrets. Restrict access to audit records.
- Do not introduce a full security-access audit subsystem or silently expand the approved event catalogue.
- This decision does not remove engineering version history, selective business audit requirements or other existing integrity rules in DB-011. If those rules overlap with an access-management mutation, obtain clarification rather than silently dropping or expanding audit coverage.
- Audit retention, exact metadata, access permissions, physical storage and event delivery remain open.

## AUTH-012 — API-owned Authentication and Authorization

Keep authentication and authorization inside the existing API application. No dedicated `packages/auth` workspace or independent authentication service is approved.

| Workspace | Responsibility |
| --- | --- |
| `apps/api` | Authentication endpoints, session lifecycle, central permission resolver, authorization checks, admin workflows and domain orchestration |
| `packages/db` | Server-only Drizzle schemas, queries, session persistence, tenant-scoped data access and transactions |
| `packages/contracts` | Browser-safe Zod request/response contracts and public types |
| `packages/constants` | Static permission identifiers and other safe shared constants |
| `apps/web` | Login UI, session-aware routing, and permission-aware presentation |
| `apps/desktop` | External browser login integration and secure desktop credential handling |

- Keep DB access and confidential session/password logic out of browser-safe packages and the renderer. Public permission identifiers are not secrets and do not confer authorization.
- Use existing stack and dependency boundaries. Keep API authorization authoritative for Web and Desktop.
- Apply authorization in protected service/data-access paths as well as HTTP routes. UI gating is for usability only.
- Exact module paths, API shapes, middleware design, authentication library and dependency choices are not approved by this decision.

## Implementation acceptance criteria

These are review/verification criteria for future authorized implementation work, not instructions to create tests.

| Scenario | Required behavior |
| --- | --- |
| Public registration attempt | No public registration path |
| Protected request with missing, expired or revoked session | Reject |
| User requests another organization's resource | Reject, regardless of supplied IDs, role or overrides |
| User requests a project without an assignment | Reject under ordinary project-access rules |
| Assigned user requests a new well in that project | Apply the same project-level effective permissions |
| User lacks the required operation permission | Reject on the server, even if the UI exposes the operation |
| Assignment removed or permission revoked | Subsequent access reflects the change; a valid session is not a bypass |
| Previously saved report references a user whose access was removed | Preserve historical attribution and authorized historical access |
| Desktop authorization code is expired, reused or not bound to the initiating flow | Reject the exchange |
| Authentication audit event contains credentials | Never persist secret values in logs |

## Open decisions and implementation scope

- Account activation, recovery, lifecycle, administrator bootstrap and organization provisioning.
- System/organization administrator responsibilities, cross-organization administration or account transfer (if ever required), and exact delegation rules.
- Built-in roles, custom-role ownership, role cardinality, permission catalogue and override precedence.
- Password hashing, password policy, rate-limit parameters, MFA, session expiry/renewal and credential persistence.
- Secure Desktop callback/exchange protocol, IPC, offline support and device-session policy.
- Permission behavior for aggregated reports and calculations that consume data from multiple modules, including whether to redact, reject, or apply an explicit aggregate permission. Never leak unauthorized source data by default.
- Physical schemas, endpoint contracts, tenant query/transaction interfaces, audit retention and authentication library selection.

Follow `AGENTS.md`, `04-database-design.md`, `05-schema-and-validation.md`, and `07-domain-model.md` when implementing related functionality. The latest approved decisions here resolve the earlier open identity and access model; do not treat older multi-organization identity proposals as active requirements. Raise material gaps and contradictions with the owner before implementing the affected behavior.

Do not create, generate, modify or delete tests, fixtures, mocks, test infrastructure or test dependencies without explicit owner authorization. Existing checks may be run using actual repository scripts. Report unverified behavior honestly. No dependency, schema, migration, code, or test implementation is authorized merely by the creation of this document.
