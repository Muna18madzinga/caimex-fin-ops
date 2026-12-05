# API reference

Base URL: `/api/v1` on the backend (port `8000`), or through the web proxy at `http://127.0.0.1:5173/api/v1` when running with Docker Compose.

Interactive documentation is generated from the code and served by the backend at **`/docs`** (Swagger UI) and **`/redoc`**; the raw schema is at `/openapi.json`.

## Authentication

Except for the system endpoints and `auth/bootstrap`, `auth/login` and `auth/organizations`, every request needs a bearer token:

```http
Authorization: Bearer <token>
```

```bash
# First run only: create the organisation and its administrator
curl -X POST http://127.0.0.1:8000/api/v1/auth/bootstrap \
  -H 'Content-Type: application/json' \
  -d '{"bootstrap_token":"<CAIMEX_BOOTSTRAP_TOKEN>","organization":"Nexus Enterprises",
       "email":"admin@nexus.example","password":"a-long-passphrase"}'

# Sign in
curl -X POST http://127.0.0.1:8000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@nexus.example","password":"a-long-passphrase"}'
```

All data is scoped to the caller's organisation.

## Endpoints

### System

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | — | Liveness |
| GET | `/ready` | — | Readiness: database schema is available |

### Authentication and users

| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| POST | `/auth/bootstrap` | bootstrap token | Create the first organisation and administrator (once) |
| POST | `/auth/organizations` | provisioning token (`x-caimex-org-provisioning-token`) | Provision another organisation |
| POST | `/auth/login` | — | Exchange email and password for a bearer token (throttled) |
| GET | `/auth/me` | any | Current principal |
| GET | `/auth/users` | `org_admin` | List users in the organisation |
| POST | `/auth/users` | `org_admin` | Create a user with a role |

### Usage ledger

| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| GET | `/usage` | any | Usage records with filters |
| POST | `/usage` | `org_admin`, `ai_engineer` | Ingest usage; cost is priced server-side from the rate card |

### Analytics

| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| GET | `/bootstrap` | any | Initial payload for the web app |
| GET | `/summary` | any | Spend, tokens, requests and tasks for a period, with cost breakdown by token type |
| GET | `/forecast` | any | Spend forecast |
| GET | `/roi` | any | Measured cost and estimated value by department and use case |
| GET | `/catalog` | any | Departments, workloads, models and providers |

### Investigations

| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| GET | `/investigations` | any | Persisted investigation history |
| POST | `/investigations` | `org_admin`, `finops_manager`, `financial_analyst` | Run an investigation. Body: `{"month": "2026-11", "prompt": "Why did spend rise?"}` |

### Governance

| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| GET | `/governance/state` | any | Proposals, decisions, budgets and events |
| POST | `/governance/proposals/{id}/{action}` | `org_admin`, `finops_manager` | `action` is `approve`, `reject`, `execute` or `verify`. Execution requires a prior approval by a different user and is refused for high-risk proposals |
| PUT | `/governance/budgets/{department}/{month}` | `org_admin`, `finops_manager` | Set a departmental budget |

### AI context

| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| GET | `/ai-context` | any | Organisation ledger context consumed by the Node AI gateway |

## AI gateway (Node)

Served on port `8787`, proxied at `/api/ai/*`.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Liveness |
| GET | `/api/ai/status` | Which provider is configured |
| POST | `/api/ai/ask` | Free-form question answered by an LLM calling CAIMEX analytics tools (needs a provider key and a signed-in user) |
| GET | `/api/rate-card` | Model prices and source date |

## Errors

Errors use FastAPI's standard shape, `{"detail": ...}`. Status codes: `401` (missing or invalid token), `403` (role or separation-of-duties violation), `404`, `409` (conflicting state, such as a second bootstrap), `422` (validation), `429` (sign-in throttled), `503` (database not ready).
