# DriftWatch — Next Task: REST API Endpoint Planning

## Objective

Before implementing backend routes, the team must review and finalize the REST API endpoints required for the DriftWatch MVP.

**Tech stack:** Node.js, Express, TypeScript, PostgreSQL, Drizzle ORM.

**Base URL:** `/api/v1`

**Core database tables:** `users`, `projects`, `project_members`, `endpoints`, `test_runs`.

The goal is to support authentication, project management, role-based access control, API configuration, HTTP test execution, assertion evaluation, contract drift detection, scheduled testing, and historical results.

---

## 1. Authentication APIs

Responsible for user registration, login, logout, and retrieving the currently authenticated user.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/v1/auth/register` | Register a new user |
| POST | `/api/v1/auth/login` | Authenticate using email and password |
| POST | `/api/v1/auth/logout` | End the current session |
| GET | `/api/v1/auth/me` | Retrieve the authenticated user's profile |

**Requirements:**
- Validate registration and login inputs.
- Store password hashes, never plain-text passwords.
- Prevent duplicate email registrations.
- Protect all routes that require authentication.
- Choose and document a session/token strategy before implementation.

## 2. Projects APIs

Responsible for creating and managing projects.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/v1/projects` | Create a project |
| GET | `/api/v1/projects` | List projects accessible to the current user |
| GET | `/api/v1/projects/:projectId` | Retrieve project details |
| PATCH | `/api/v1/projects/:projectId` | Update project name or description |
| DELETE | `/api/v1/projects/:projectId` | Delete a project |

**Requirements:**
- The authenticated user becomes the project owner when creating a project.
- Project creation must also create a `project_members` entry with role `OWNER`.
- Only authorized project members may access project data.
- Only the owner may delete a project or perform owner-restricted operations.
- Project deletion must follow the existing database cascade behavior.

## 3. Project Members / RBAC APIs

Responsible for collaboration and project-level permissions.

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/projects/:projectId/members` | List project members and their roles |
| POST | `/api/v1/projects/:projectId/members` | Add an existing registered user to a project |
| PATCH | `/api/v1/projects/:projectId/members/:userId` | Change a member's role |
| DELETE | `/api/v1/projects/:projectId/members/:userId` | Remove a member from a project |

**Requirements:**
- Support the existing roles: `OWNER` and `MEMBER`.
- Only owners may add members, change roles, or remove other members.
- A user cannot be added to the same project twice.
- Do not allow removal or demotion of the last owner.
- Keep `projects.owner_id` and the corresponding `project_members.role` consistent.
- Only add users who are already registered; invitations can be a future feature.

**Permission proposal for team review:**
- `OWNER`: Full project control, including member management and deletion.
- `MEMBER`: View project information and manage endpoints and tests within the project.

## 4. Endpoint Configuration APIs

Responsible for storing and managing the target APIs that DriftWatch will test.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/v1/projects/:projectId/endpoints` | Create an endpoint configuration |
| GET | `/api/v1/projects/:projectId/endpoints` | List endpoints in a project |
| GET | `/api/v1/endpoints/:endpointId` | Retrieve one endpoint's configuration |
| PATCH | `/api/v1/endpoints/:endpointId` | Update endpoint configuration |
| DELETE | `/api/v1/endpoints/:endpointId` | Delete an endpoint |

**Endpoint configuration should support:**
- Name, target URL and HTTP method.
- Request headers and query parameters.
- Request body.
- Authentication configuration.
- Assertions for status code, latency and response fields.
- Expected response contract/schema.
- Scheduling configuration and active/inactive status.

**Requirements:**
- Validate URLs, HTTP methods and request configuration.
- Store flexible configuration in the existing JSONB fields.
- Ensure an endpoint belongs to the specified project.
- Verify project membership and permissions on every request.
- Do not expose stored credentials in API responses or logs.

## 5. Test Execution APIs

Responsible for executing configured requests against target APIs and saving their results.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/v1/endpoints/:endpointId/test-runs` | Manually execute a test for an endpoint |
| GET | `/api/v1/endpoints/:endpointId/test-runs` | Retrieve an endpoint's test history |
| GET | `/api/v1/test-runs/:testRunId` | Retrieve the details of one test run |

**Requirements:**
- Execute the configured HTTP request against the target API.
- Measure response time and capture the HTTP status code.
- Evaluate configured assertions.
- Compare the response with the expected contract.
- Store assertion results, contract differences, response information, errors and execution time in `test_runs`.
- Record `trigger_type` as `manual` for user-initiated runs.
- Set `passed` to `true` only when all required checks pass; set it to `false` when a check fails. Keep it `null` when no final verdict can be established.
- Handle timeouts, network errors and invalid responses gracefully.
- Enforce reasonable request timeouts and response-size limits.

**Important:** This route initiates an execution, while the actual HTTP execution, assertion engine and contract comparison should live in separate backend service modules. Keep the route handler thin.

## 6. Contract Validation APIs

The expected contract is stored in the `endpoints.contract` JSONB field. Contract validation can initially be performed as part of every test run.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/v1/endpoints/:endpointId/contract-validation` | Validate the endpoint's latest response against its saved contract |

**Requirements:**
- Validate the response structure and field types against the configured contract.
- Detect missing fields, unexpected fields and type changes according to the agreed comparison rules.
- Return validation results and contract differences.
- Persist results through the associated test run where applicable.

**Scope decision:** This separate route is optional. If contract validation always happens during test execution, the team may instead implement it exclusively inside the test-run service. Avoid duplicating execution logic.

## 7. Scheduling APIs

Responsible for configuring and managing recurring API tests using `node-cron`.

| Method | Route | Purpose |
|---|---|---|
| PUT | `/api/v1/endpoints/:endpointId/schedule` | Create or update an endpoint's schedule |
| DELETE | `/api/v1/endpoints/:endpointId/schedule` | Remove the endpoint's schedule |

**Requirements:**
- Store the cron expression in `schedule_cron`.
- Validate cron expressions before saving them.
- Use `is_active` to determine whether scheduled testing is enabled.
- Register, update and remove scheduled jobs when configurations change.
- Record scheduled executions with `trigger_type = scheduled`.
- Ensure a scheduled test uses the same execution and persistence logic as a manual test.
- Prevent duplicate cron jobs for the same endpoint.
- Handle deleted or inactive endpoints safely.

**Implementation note:** The scheduler should be a dedicated backend service, not logic embedded directly in route handlers.

## 8. Dashboard and Monitoring APIs

Responsible for displaying project health and historical testing metrics.

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/projects/:projectId/dashboard` | Retrieve project-level health metrics |
| GET | `/api/v1/projects/:projectId/test-runs` | Retrieve test history across project endpoints |
| GET | `/api/v1/projects/:projectId/health` | Retrieve an API health summary |

**Suggested metrics:**
- Total endpoints and active scheduled endpoints.
- Total test runs.
- Passed and failed test counts.
- Success rate over a defined time window.
- Average response time.
- Recent failures and contract differences.
- Latest test result for each endpoint.

**Requirements:**
- Calculate metrics from `endpoints` and `test_runs`.
- Support sensible pagination and time-window filters for historical results.
- Restrict data to projects the current user may access.
- Avoid storing duplicate aggregate data unless a demonstrated performance need arises.

## 9. System Health API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Check whether the backend is running |

The health route should return a simple status response. If database connectivity is checked, it should report that separately from basic process health.

---

## 10. Common API Requirements

All API classes must follow these conventions:

1. **Authentication:** Protect private routes and identify the current user.
2. **Authorization:** Verify project membership and role permissions on every request.
3. **Validation:** Validate request bodies, route parameters, query parameters and cron expressions.
4. **Consistent responses:** Agree on a common success and error response structure.
5. **HTTP status codes:** Use appropriate codes, including `200`, `201`, `204`, `400`, `401`, `403`, `404`, `409` and `500`.
6. **Pagination:** Add pagination to project endpoints and test history where needed.
7. **Error handling:** Use centralized Express error handling.
8. **Security:** Prevent unauthorized access to projects, SSRF risks when calling user-supplied URLs, credential exposure and excessive response sizes.
9. **Database consistency:** Use Drizzle ORM and transactions for operations that must update related rows together.
10. **Testing:** Test authorization, validation, success cases and failure cases for each API class.

---

## 11. Suggested Implementation Order

1. Authentication and current-user middleware.
2. Projects APIs.
3. Project members and RBAC.
4. Endpoint configuration APIs.
5. HTTP execution service and manual test-run API.
6. Assertion engine and contract validation.
7. Test-run history APIs.
8. Scheduling service and schedule APIs.
9. Dashboard and health metrics.
10. Integration tests and security review.

