# Authentication and Authorization

Daily Drilling & Mud Report (DMR) — Architecture decision record.
Status: 11 approved architectural decisions; AUTH-009 deferred. Implementation details listed as open are not approved defaults.

This document defines identity ownership, authentication, session management, project access, authorization, tenant isolation, audit scope, and workspace responsibilities. It is not a physical database schema, a complete permission catalogue, or authorization to implement the entire authentication system immediately.

## Decision index

| ID | Decision | Status |
| --- | --- | --- |
| AUTH-001 | Single Organization User Ownership | Approved (revised) |
| AUTH-002 | Public Organization Signup and Administrator-created Accounts | Approved (revised) |
| AUTH-003 | Username and Password | Approved |
| AUTH-004 | PostgreSQL-backed Server-side Sessions | Approved |
| AUTH-005 | RBAC with Individual Permission Overrides | Approved (revised) |
| AUTH-006 | Organization Administrators and Project Assignments | Approved (revised) |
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

## AUTH-002 — Public Organization Signup and Administrator-created Accounts

- Anyone can register through the public web panel to create a new organization and become its primary administrator. The API creates the organization, account and administrator assignment in one transaction. If any step fails, roll back all three.
- The server assigns the new organization and initial administrative scope. Public signup cannot join or claim an existing organization, attach an existing account, or select privileges or projects.
- Only an authorized administrator can create additional accounts within their own organization, subject to delegation limits. AUTH-001 still applies to every account.
- The primary administrator has the organization-wide access defined in AUTH-006. Account activation remains deferred under AUTH-009.

## AUTH-003 — Username and Password

- Users authenticate with a username and password. Email is not required for login.
- The username is unique across the system, as established in the authentication-method discussion. It is not the organization authorization boundary.
- Store passwords only as secure password hashes; never store or log plaintext passwords or reversible password representations.
- Return only safe account information in API responses. Password hashes and other credentials are server-only.
- Store Latin usernames in lowercase. Normalize usernames to lowercase for registration, changes and login. Enforce global uniqueness on the stored value.
- Accept passwords of 15–128 characters and hash them with Bun's built-in Argon2id. Rate-limit login attempts. The owner delegated the exact identifier syntax, hash parameters and throttling settings within these constraints. MFA and SSO remain open.

## AUTH-004 — PostgreSQL-backed Server-side Sessions

- Maintain authoritative session state on the server, persisted in PostgreSQL.
- Clients hold only an opaque, unpredictable, confidential session credential. Do not use JWT access/refresh tokens for this approved session architecture.
- Validate the session on every protected request, including expiration and revocation. Session authentication alone does not authorize access to a resource.
- Support server-side session revocation and forced logout. A revoked session must not authorize subsequent protected requests.
- Resolve current access rights on the server; an existing session must not grant permissions that have been removed. Any caching must preserve this invariant.
- Web and Desktop share the same identity, session validation, and authorization model; their credentials and session instances need not be shared.
- Do not add Redis solely for session management.

Expire each session on the server after 30 minutes of inactivity or 12 hours from login, whichever comes first. Activity cannot extend the absolute deadline. Follow AUTH-008 for web cookie and CSRF controls. Rotation, Remember Me, concurrent-device policy, session cleanup and lock cleanup integration remain open.

## AUTH-005 — RBAC with Individual Permission Overrides

- Each user has exactly one role in each assigned project. That role provides the base permissions for that project. Authorized administrators may configure individual permission overrides for a user within a project.
- For ordinary users, verify organization ownership and project assignment before applying any override. Each permission has one effective override state per assignment. Refer to AUTH-006 for organization administrators.
- An explicit `allow` grants the permission even if the role lacks it. An explicit `deny` blocks the permission even if the role grants it. With `inherit` or no override, use the role's grant for that permission. If the role has no grant, deny access.
- Evaluate permissions centrally against the actual resource and its organization/project ownership. Business code should check a permission rather than depend on a role display name.
- Use deny-by-default and least privilege. A missing grant is not an authorization grant. Overrides must never circumvent tenant isolation or project assignment requirements.
- Administrators must not be able to escalate their own privileges or grant privileges outside their authorized delegation scope.
- Project permission delegation rules remain open.

## AUTH-006 — Organization Administrators and Project Assignments

Each organization has exactly one primary administrator and may have multiple additional administrators. Only the primary administrator can grant or revoke administrator status for other users in that organization. The server must enforce this restriction on all paths, including account creation and role changes. Revoking administrator status removes the organization-wide grant on the next request without deleting the account.

Both the primary and additional administrators manage users, projects and permissions and have full access to every current and future project, well and module in their own organization. They need no project assignment. Project roles and individual overrides do not restrict this grant. A project role name cannot confer organization administrator status.

The server must verify current administrator status and resource ownership on every protected request. All users, including administrators, follow edit locks, version checks, business rules and audit requirements.

For ordinary users:

- Assign a user to one or more specific projects in their organization. Organization ownership alone does not grant ordinary users access to all its projects.
- A user can have different roles in different projects. Changing a role or individual override in one project must leave other assignments unchanged.
- An assigned user can access all wells belonging to that project, subject to their effective operation permissions. New wells in the project follow the same rule.
- Do not require independent well or module assignments. Module-specific operations are controlled through permission keys, not separate scope hierarchies.
- Removing an assignment removes that project's access without deleting the user, their other assignments, or the historical records they created.
- Authorization must validate the actual parent project of a well or module record; an arbitrary project ID supplied by the client cannot establish ownership.

Conceptual relationships (not a physical ERD):

```text
Organization 1 --- N User
Organization 1 --- N Project
User         1 --- N ProjectAssignment N --- 1 Project
Project      1 --- N Well

ProjectAssignment -> exactly one role and optional individual overrides
```

## AUTH-007 — Built-in and Custom Roles with Static Permissions

- Define the recognized permission identifiers in a static TypeScript registry maintained by developers.
- Provide protected built-in roles and administrator-managed custom roles.
- Custom roles are composed from existing recognized permissions. An administrator cannot create an executable permission that the software does not implement.
- Role and override administration must be authorized on the server. Never rely on UI controls alone to prevent unauthorized grants.
- Do not treat illustrative role names (Administrator, Mud Engineer, Viewer) or sample permission identifiers as an approved catalogue.
- Exact built-in roles, permission mappings, protection rules, custom role ownership/reuse, role editing/deletion behavior, and privilege delegation are open.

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
- Check resource ownership and resolve access under AUTH-006 (organization administrator or assigned user with the required operation permission) for reads and writes, including list queries, nested resources, exports, report assembly, cross-module reads, historical versions, restores and cascade operations.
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
| Public organization signup | Create a new organization and its primary administrator together |
| Signup with a duplicate username or failed account creation | Leave no partial organization or administrator assignment |
| Public signup targeting an existing organization or requesting additional privileges | Reject |
| Protected request with missing, expired or revoked session | Reject |
| User requests another organization's resource | Reject, regardless of supplied IDs, role or overrides |
| Primary administrator appoints or demotes another user in the same organization | Allow the change without changing the primary administrator |
| Additional administrator attempts to appoint or demote an administrator | Reject even when creating an account or changing a role |
| Organization administrator requests a new project in their organization without an assignment | Allow all project operations subject to business rules and concurrency checks |
| Organization administrator requests another organization’s data | Reject |
| Ordinary user requests a project without an assignment | Reject |
| A second role is added to the same user and project | Reject simultaneous roles. A role change replaces the current role for that assignment. |
| A user has different roles and overrides in two projects | Resolve permissions independently for the requested project |
| Assigned user has an explicit `allow` or `deny` that differs from the role | Apply the individual decision for that permission in that project |
| An override is reset to `inherit` | Apply the current role's permission on the next request |
| Assigned user requests a new well in that project | Apply the same project-level effective permissions |
| User lacks the required operation permission | Reject on the server, even if the UI exposes the operation |
| Assignment removed or permission revoked | Subsequent access reflects the change; a valid session is not a bypass |
| Previously saved report references a user whose access was removed | Preserve historical attribution and authorized historical access |
| Desktop authorization code is expired, reused or not bound to the initiating flow | Reject the exchange |
| Authentication audit event contains credentials | Never persist secret values in logs |

## Open decisions and implementation scope

- Account activation, recovery and lifecycle. Public organization signup and primary administrator creation are defined in AUTH-002.
- Primary administrator succession and delegation of project permissions. Cross-organization administration and account transfer remain outside the approved scope.
- Built-in roles, custom-role ownership and the permission catalogue.
- MFA, SSO, session rotation, concurrent devices and persistent login. AUTH-003 and AUTH-004 define the approved password and session limits.
- Secure Desktop callback/exchange protocol, IPC, offline support and device-session policy.
- Permission behavior for aggregated reports and calculations that consume data from multiple modules, including whether to redact, reject, or apply an explicit aggregate permission. Never leak unauthorized source data by default.
- Technical schema, API contract and security implementation details are delegated within the approved scope. Organization and user administration decisions must be settled with the owner before implementation. This delegation does not authorize applying migrations. Audit retention and administrative access to audit records remain open.

Follow `AGENTS.md`, `04-database-design.md`, `05-schema-and-validation.md`, and `07-domain-model.md` when implementing related functionality. The latest approved decisions here resolve the earlier open identity and access model; do not treat older multi-organization identity proposals as active requirements. Raise material gaps and contradictions with the owner before implementing the affected behavior.

Do not create, generate, modify or delete tests, fixtures, mocks, test infrastructure or test dependencies without explicit owner authorization. Existing checks may be run using actual repository scripts. Report unverified behavior honestly. No dependency, schema, migration, code, or test implementation is authorized merely by the creation of this document.
