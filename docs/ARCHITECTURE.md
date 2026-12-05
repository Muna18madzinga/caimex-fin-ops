# Architecture

CAIMEX is three services behind a single reverse proxy, plus PostgreSQL.

```mermaid
flowchart LR
    user([Browser]) --> nginx

    subgraph web["web · nginx"]
        nginx["Static React app<br/>+ reverse proxy"]
    end

    nginx -- "/api/v1/*" --> backend
    nginx -- "/api/ai/*" --> node

    subgraph backend["backend · FastAPI"]
        auth["Auth & roles"]
        ledger["Usage ledger<br/>& pricing"]
        analytics["Analytics,<br/>forecast, ROI"]
        invest["Investigations"]
        gov["Governance<br/>approve → execute → verify"]
    end

    subgraph node["node · AI gateway"]
        loop["Tool-use loop"]
        adapters["Anthropic · OpenAI · Gemini<br/>adapters"]
    end

    backend --> db[(PostgreSQL)]
    loop -- "GET /api/v1/ai-context<br/>(caller's bearer token)" --> backend
    adapters -. "optional, needs API key" .-> llm{{LLM providers}}
```

| Service | Path | Responsibility |
| --- | --- | --- |
| **web** | `src/`, `docker/web.Dockerfile`, `docker/nginx.conf` | React 19 + Vite SPA. nginx serves the bundle, adds security headers and routes `/api/v1` and `/api/ai` to the services below. |
| **backend** | `backend/` | System of record. Owns identity, the organisation-scoped usage ledger, pricing, analytics, investigations, budgets, governance decisions and the audit trail. Schema managed by Alembic. |
| **node** | `server/` | Optional AI gateway for free-form agent chat. Runs a provider-neutral tool-use loop, reads ledger data through the backend with the caller's token, and meters its own token cost with the same rate card. |
| **db** | — | PostgreSQL 16 in Docker; SQLite for local development and tests. |

## Backend modules

| Module | Responsibility |
| --- | --- |
| `main.py` | App factory, lifespan (migrate + optional demo seed), read endpoints for summary, usage, forecast, ROI, catalog and investigations |
| `auth.py` | Password hashing, signed bearer sessions, organisation provisioning, atomic first-admin bootstrap, persistent login throttling, role checks |
| `ingestion.py` | Validated usage ingestion, priced server-side |
| `pricing.py` | Token-level pricing (input, cached input, output, reasoning) and policy replay |
| `analytics.py` | Period aggregation, forecast and ROI calculations |
| `investigation.py` | Anomaly detection and change attribution between periods |
| `governance.py` | Proposal state machine, budgets and governance events |
| `models.py`, `database.py`, `migrate.py`, `alembic/` | Persistence and versioned schema migrations |
| `seed.py`, `demo.json.gz` | Idempotent loader for the synthetic Nexus Enterprises dataset |

## Shared domain logic

`src/core/` is framework-free TypeScript used by both the React app and the Node gateway: rate card, synthetic data generator, analytics, investigation, optimisation, forecast and ROI engines. The backend's demo fixture (`backend/demo.json.gz`) is exported from this code with `npm run data:export`, so the UI and the API compute from identical records.

## Security model

- **Authentication.** Email and password, hashed with scrypt and a per-user salt. Successful sign-in returns an HMAC-signed bearer token (`AUTH_SIGNING_SECRET`).
- **Tenant isolation.** Every ledger, investigation, governance and budget query is filtered by the caller's `organization_id`.
- **Roles.** `org_admin`, `finops_manager`, `ai_engineer`, `financial_analyst`, `auditor`. For example, only `org_admin` and `ai_engineer` can ingest usage, and only `org_admin` and `finops_manager` can decide proposals or edit budgets.
- **Separation of duties.** A proposal must be executed by a different approver from the one who approved it.
- **Bootstrap.** The first administrator is created once with `CAIMEX_BOOTSTRAP_TOKEN`; a database-level claim makes concurrent attempts safe. Further organisations need `CAIMEX_ORG_PROVISIONING_TOKEN`.
- **Brute-force protection.** Failed sign-ins are throttled in the database, so limits hold across API workers.
- **Edge.** nginx sets `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy`, and hides its version. Containers run as non-root users.

## Governance boundary

Optimisation proposals move through `proposed → approved → executed → verified` (or `rejected`). Execution writes to the CAIMEX sandbox only: no provider account, gateway or routing configuration is changed. Verification replays recorded token counts under the new policy and is labelled as a simulation.

## Production roadmap

1. Live usage connectors: provider usage and cost APIs, or AI-gateway logs.
2. Policy execution through a writable AI gateway (e.g. LiteLLM or Portkey), with rollback.
3. SSO (OIDC/SAML) alongside password sign-in.
4. Versioned rate cards with effective dates.
5. Observability: structured logs, metrics and tracing; managed backups.
