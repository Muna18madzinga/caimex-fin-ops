# CAIMEX AI FinOps — Backend API

**Control AI costs. Maximise AI value.**

CAIMEX AI FinOps is an API-first backend for enterprise AI cost governance. It ingests token usage, calculates costs from a configurable model rate card, stores a queryable usage ledger, produces executive spend analytics, identifies cost drivers, and manages model-optimisation proposals through a human approval workflow.

> **Submission/demo boundary:** The included rate card and seeded usage are synthetic. Optimisation execution changes only the proposal's sandbox status. It does not change production model routing, provider accounts, or billing.

## Backend capabilities

| Capability | Implementation |
|---|---|
| REST API | FastAPI, versioned under `/api/v1` |
| Persistence | SQLAlchemy ORM; SQLite for local demo, PostgreSQL-compatible URL for shared environments |
| Cost accounting | Token-level input, cached-input, output and reasoning-token pricing |
| Usage ledger | Ingestion, date/model/agent/department filters, pagination |
| Executive analytics | Spend, request volume, completed tasks, cost per task, model and agent breakdowns |
| Forecasting | Current-month run-rate projection |
| Investigation | Specialist cost-driver analysis and optimisation proposal generation |
| Governance | Human approval required before sandbox execution |
| Audit | Records usage ingestion, investigations, approvals and sandbox execution |
| API protection | Optional shared API key via `X-API-Key`; enforced when configured |
| Operations | Liveness, database readiness, request IDs, security response headers |
| Quality | Pytest suite and GitHub Actions CI workflow |

## Architecture

```text
        Web dashboard / CLI / external AI workloads
                         |
                         v
              FastAPI REST API layer
             /api/v1 + OpenAPI / Swagger
                         |
          +--------------+---------------+
          |              |               |
          v              v               v
     Usage ledger   Analytics API   Governance API
          |              |               |
          v              v               v
     Cost engine    Forecasting     Investigation
          |                              |
          v                              v
     Model rate card              Specialist agents
                                         |
                                         v
                               Optimisation proposals
                                         |
                                  Human approval
                                         |
                                         v
                                Sandbox execution
                                         |
                                         v
                                    Audit log
          \              |               /
           +-------------v---------------+
                    SQLAlchemy ORM
                         |
                SQLite / PostgreSQL
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for component responsibilities and trust boundaries.

## Quick start

Requirements: Python 3.11 or later.

```bash
python -m venv .venv
# Linux/macOS
source .venv/bin/activate
# Windows PowerShell
# .venv\\Scripts\\Activate.ps1

python -m pip install --upgrade pip
pip install -e ".[dev]"
cp .env.example .env
python -m scripts.seed_demo
uvicorn app.main:app --reload
```

API base: `http://127.0.0.1:8000/api/v1`  
Interactive Swagger: `http://127.0.0.1:8000/docs`  
OpenAPI schema: `http://127.0.0.1:8000/openapi.json`

The seed script creates illustrative model rates and usage records. It does not connect to live AI providers.

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Liveness check |
| GET | `/ready` | Database readiness check |
| GET | `/api/v1/dashboard` | Executive summary, forecast and spend breakdowns; accepts `from` and `to` |
| POST | `/api/v1/usage` | Validate, price and persist a usage event |
| GET | `/api/v1/usage` | Usage ledger with filters and pagination |
| GET | `/api/v1/rates` | Active model rate card |
| POST | `/api/v1/investigations/run` | Run cost investigation and create proposals |
| GET | `/api/v1/optimisations` | List proposals; optional `status` filter |
| POST | `/api/v1/optimisations/{id}/approve` | Record named human approval |
| POST | `/api/v1/optimisations/{id}/execute-sandbox` | Execute approved proposal in sandbox only |
| GET | `/api/v1/audit` | Paginated audit history |

Full request and response guidance: [`docs/API.md`](docs/API.md).

### Example: ingest usage

```bash
curl -X POST http://127.0.0.1:8000/api/v1/usage \\
  -H 'Content-Type: application/json' \\
  -d '{
    "department": "Customer Support",
    "agent_name": "Support Triage Agent",
    "provider": "Anthropic",
    "model": "claude-haiku-demo",
    "input_tokens": 12000,
    "cached_input_tokens": 3000,
    "output_tokens": 1500,
    "reasoning_tokens": 0,
    "requests": 1,
    "tasks_completed": 1,
    "latency_ms": 610,
    "quality_score": 95.2
  }'
```

### Example: run the governance workflow

1. `GET /api/v1/dashboard` — review spend and forecast.
2. `POST /api/v1/investigations/run` — identify cost drivers and create proposals.
3. `GET /api/v1/optimisations` — inspect recommendations.
4. `POST /api/v1/optimisations/{id}/approve` with `{"approved_by":"FinOps Lead"}`.
5. `POST /api/v1/optimisations/{id}/execute-sandbox`.
6. `GET /api/v1/audit` — review the recorded actions.

## Configuration

Copy `.env.example` to `.env` and configure the deployment environment.

- `DATABASE_URL`: SQLite by default; use a PostgreSQL SQLAlchemy URL for a shared deployment.
- `CAIMEX_API_KEY`: if set, every `/api/v1` route requires `X-API-Key` with the configured value. Leave empty for local demo use only.
- `CORS_ORIGINS_RAW`: comma-separated trusted frontend origins.
- `ENVIRONMENT`: runtime environment label.

Never commit `.env`, API keys, production credentials, or real customer usage data.

## Docker

```bash
docker compose up --build
```

The API listens on port `8000`. Docker Compose persists the local SQLite database in a named volume. For a shared or production environment, configure PostgreSQL, TLS termination, managed secrets, backups, and an identity-aware authorisation layer.

## Tests and CI

```bash
ruff check app tests scripts
pytest -q
```

GitHub Actions runs lint and tests on pushes and pull requests. See `.github/workflows/ci.yml`.

## Repository layout

```text
app/
  agents/       # cost investigation, optimisation and orchestration
  core/         # API security primitives
  services/     # deterministic pricing and analytics services
  config.py     # environment-backed settings
  database.py   # SQLAlchemy engine and sessions
  main.py       # REST API, middleware and lifecycle
  models.py     # persistence models
  schemas.py    # request validation and response contracts
docs/           # API and architecture documentation
scripts/        # synthetic demo-data seeding
tests/          # API and deterministic pricing tests
.github/        # automated CI workflow
```

## Current limitations and next production steps

- Demo data and quality scores are illustrative; connect verified provider telemetry and evaluation results before making business decisions.
- The shared API key is a simple deployment gate, not a replacement for user identity, role-based access control, tenant isolation, or per-user approval authority.
- Rate-card maintenance is currently an operational/database task; production deployments should add versioned rate-card administration and effective dates.
- Forecasting is a transparent run-rate projection, not a statistical guarantee.
- Sandbox execution is a governance simulation, not a live provider routing integration.
- Before production use, add database migrations, tenant-scoped authorisation, secrets management, backup/restore procedures, provider adapters, workload replay, monitoring, and rollback controls.
