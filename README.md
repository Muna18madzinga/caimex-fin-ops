# CAIMEX AI FinOps

**Control AI costs. Maximise AI value.**

[![CI](https://github.com/Muna18madzinga/caimex-fin-ops/actions/workflows/ci.yml/badge.svg)](https://github.com/Muna18madzinga/caimex-fin-ops/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/python-3.11%2B-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688)
![React](https://img.shields.io/badge/React_19-web_app-61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

> The Nexus Enterprises figures and evaluations are reproducible synthetic demonstration data. Approval, budgets, investigations and audit records are persisted by the FastAPI service. Sandbox execution does not change live provider settings. See [local setup and verification](docs/INTEGRATION.md).

CAIMEX monitors, predicts and optimises enterprise AI expenditure. It does more than chart a provider bill: five specialised agents explain *why* spend moved, test cheaper models against quality floors, forecast the budget impact, and route every consequential change through human approval before it is executed and verified.

The demo runs on **Nexus Enterprises**, a fictional company with 15 production AI agents across 7 departments, 3 providers and 10 models, from December 2025 to November 2026.

![Autonomous investigation](artifacts/devpost/screenshots/04-autonomous-investigation.png)

## Contents

- [The problem](#the-problem)
- [Repository structure](#repository-structure)
- [Web app](#web-app)
- [Connected enterprise stack](#connected-enterprise-stack)
- [Backend API](#backend-api)
- [Quality checks and CI](#quality-checks-and-ci)
- [Data honesty](#data-honesty)
- [Limitations](#limitations)
- [License](#license)

## The problem

Organisations are deploying AI models, APIs and autonomous agents to automate tasks and make decisions. Every API request, model interaction, automated workflow and reasoning step adds to the bill. Once a business runs several AI systems, it becomes hard to see where the money goes, predict next month's spend, or tell whether the spend is producing real value.

Most monitoring tools report how much has been spent. They don't explain why costs are rising or what to do about it. CAIMEX answers:

- Why are our AI costs increasing?
- Which agents and models consume the most resources?
- Where are we spending money unnecessarily?
- What will our AI expenditure look like next month?
- Can we get the same outcomes at a lower cost?
- What measurable business value are we getting from AI?

## Repository structure

The repository contains these components:

| Component | Stack | Purpose |
| --- | --- | --- |
| **Web app** (`src/`, `server/`) | React 19, Vite, Tailwind 4, Recharts, Node API | Interactive FinOps dashboard, investigation timeline, optional LLM agent chat |
| **Connected service** (`backend/`) | Python, FastAPI, SQLAlchemy, Alembic | System of record for the web app: authenticated, organisation-scoped ledger, investigations, approvals, budgets and audit. See [`docs/INTEGRATION.md`](docs/INTEGRATION.md) |
| **Standalone API** (`app/`) | Python, FastAPI, SQLAlchemy | Lightweight API-first cost engine and governed optimisation workflow, usable without the web app |

```text
.
├── backend/                # Connected FastAPI service (auth, migrations, ledger, governance)
│   ├── alembic/            #   database migrations
│   └── tests/              #   service, auth and governance tests
├── app/                    # Standalone FastAPI API
│   ├── agents/             #   cost investigation, optimisation and orchestration
│   ├── core/               #   API security primitives
│   ├── services/           #   deterministic pricing and analytics
│   ├── config.py           #   environment-backed settings
│   ├── database.py         #   SQLAlchemy engine and sessions
│   ├── main.py             #   REST API, middleware and lifecycle
│   ├── models.py           #   persistence models
│   └── schemas.py          #   request validation and response contracts
├── src/                    # React web app
│   ├── core/               #   framework-free TypeScript engines shared by UI and Node API
│   ├── pages/, components/ #   UI
│   └── state/              #   client-side approvals, executions and budgets
├── server/                 # Node API for the web app (LLM provider adapters, tool-use loop)
├── tests/                  # Pytest suite (backend) and Playwright e2e (web app)
├── scripts/                # demo-data seeding and screenshot capture
├── docs/                   # API, architecture and test-result documentation
├── artifacts/devpost/      # screenshots
├── Dockerfile, docker-compose.yml
└── .github/workflows/ci.yml
```

## Web app

### The demo story

In November 2026 Nexus's AI spend rose **40.1%** ($178.2k → $249.6k). Run the investigation and the agents show, step by step:

1. **Anomaly**: daily spend left its expected range on 3 November and stayed out for 28 days.
2. **Attribution**: the Support Triage Agent explains 81% of the increase; the Contract Review Agent 17%.
3. **Root cause**: a release switched ticket triage from Claude Haiku 5.5 to GPT-6 Astra with high reasoning effort. Cost per ticket rose 315×. Separately, a prompt-template change broke prompt caching for contract review.
4. **Alternatives**: six models are re-priced on the agent's real token counts and checked against a 95% accuracy floor and a 2.5s latency SLA.
5. **Savings**: $80.4k a month; the December forecast falls from $280.5k to $197.5k.
6. **Recommendation**: tiered routing (Haiku 5.5, escalating 9% of tickets to Sonnet 5.5, 96.3% accuracy) and restoring the cache.
7. **Human approval** by the FinOps lead, with an audit comment.
8. **Execution** in the CAIMEX sandbox policy engine (no live provider change).
9. **Verification** by replaying 28 days of recorded traffic under the new policy.

### Screens

| Screen | What it does |
| --- | --- |
| Executive overview | Spend, tasks, cost per task, identified savings, budget utilisation, 12-month trend vs budget, provider and department split, budget warnings, opportunities, agent activity. Period filter. |
| Agent intelligence | The five CAIMEX agents with purpose, tools, permissions and activity history; registry of 15 production agents with model, token cost split, tasks, unit cost and anomalies; per-agent drawer with daily spend and model history. |
| Usage analytics | Filters for date range, provider, model and agent; spend by provider over time, token mix including reasoning tokens, model comparison, department and project costs, request trend, paginated usage records with a cost-calculation drawer. |
| Cost investigation | The nine-step timeline above, with each step labelled *Computed from usage*, *Estimate*, *Proposed*, *Human decision*, *Executed in sandbox* or *Simulated replay*. Optional free-form agent chat when a model provider key is set. |
| Forecast & budgets | Bottom-up forecast, actual vs forecast chart, scenario analysis (toggle optimisations, adoption growth), editable departmental budgets, predicted overruns, budget alerts. |
| AI return on investment | Operating cost (measured), business value and hours saved (estimated), ROI by department and use case, productivity, value-model assumptions. |
| Optimisation centre | Detected inefficiencies, alternative models, expected savings, quality and risk assessment, approve/reject with audit comments, sandbox execution, replay verification, optimisation history with measured savings. |

### Web app architecture

```text
src/core/                 Framework-free TypeScript, shared by the UI and the Node API
  data/rateCard.ts        Published list prices per 1M tokens (retrieved 4 Dec 2026)
  data/catalog.ts         Nexus departments, 15 workloads, eval results, labour benchmarks (demo)
  data/generator.ts       Deterministic daily usage records: the single source of truth
  data/budgets.ts         Monthly departmental budgets (demo)
  analytics.ts            Filters, group-bys, series, periods
  investigation.ts        Anomaly scan, change attribution, configuration-change findings
  optimisation.ts         Detection rules, re-pricing, alternative ranking, replay
  forecast.ts             Run-rate × trend forecast, scenarios, department outlook
  roi.ts                  Measured cost and tasks; estimated hours and value
  agents.ts               Five CAIMEX agents; activity computed by running their schedules over the data
  ai/types.ts             Provider-neutral LLM contract (messages, tools, usage)
server/                   Node API (no framework)
  ai/providers.ts         Anthropic Messages, OpenAI Responses and Gemini generateContent adapters
  ai/tools.ts             Analytics exposed as LLM tools
  ai/agent.ts             Tool-use loop; meters its own token cost with the same rate card
  index.ts                /api/health, /api/ai/status, /api/ai/ask, /api/rate-card
src/pages, src/components React 19 + Vite + Tailwind 4 + Recharts UI
src/state/store.ts        Approvals, executions, verifications, budgets (persisted per browser)
```

**One source of truth.** Every figure on every screen is computed from the same usage records, and every record's cost is its token counts multiplied by the rate card. Changing a price in `rateCard.ts` re-prices the whole application.

**Agents without a model key.** The five agents are deterministic analytics programs with defined tools, schedules and permissions. Their activity history is produced by running their logic over the dataset, not written by hand. With an API key, a language model can answer free-form questions by calling the same tools (`/api/ai/ask`).

### Run the web app

Requirements: Node.js 22 or later.

```bash
npm install
npm run dev            # Node API on :8787 and app on :5173
```

The app reads persisted data from the `backend/` service, so start it first (see [Connected enterprise stack](#connected-enterprise-stack)).

Optional: copy `.env.example` to `.env` and set one of `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` or `GEMINI_API_KEY` to enable the free-form agent chat. The Node API reads `.env` on start.

Production build: `npm run build && npm run preview` (with `npm run start:api` in another terminal).

## Connected enterprise stack

The full product runs the React web app against the `backend/` FastAPI service, which persists usage, investigations, approvals, budgets and audit events, and enforces organisation-scoped sign-in with five roles. The Node server handles optional LLM provider chat over the authenticated ledger.

```bash
cp .env.example .env    # set CAIMEX_DB_PASSWORD, AUTH_SIGNING_SECRET, CAIMEX_BOOTSTRAP_TOKEN, CAIMEX_ORG_PROVISIONING_TOKEN
docker compose up --build
```

The web UI is served at `http://127.0.0.1:5173`. On first run choose **Set up a new organisation** and create the initial administrator with the one-time bootstrap token. For local development without Docker, migrations, seeding and verification, see [`docs/INTEGRATION.md`](docs/INTEGRATION.md).

## Backend API

The `app/` package is a standalone, API-first Python service for enterprise AI cost governance. It ingests token usage, calculates costs from a configurable model rate card, stores a queryable usage ledger, produces executive spend analytics, identifies cost drivers, and manages model-optimisation proposals through a human approval workflow.

> **Demo boundary:** the seeded rate card and usage are synthetic. Optimisation execution changes only the proposal's sandbox status. It does not change production model routing, provider accounts, or billing.

### Capabilities

| Capability | Implementation |
|---|---|
| REST API | FastAPI, versioned under `/api/v1` |
| Persistence | SQLAlchemy ORM; SQLite for local use, PostgreSQL-compatible URL for shared environments |
| Cost accounting | Token-level input, cached-input, output and reasoning-token pricing |
| Usage ledger | Ingestion, date/model/agent/department filters, pagination |
| Executive analytics | Spend, request volume, completed tasks, cost per task, model and agent breakdowns |
| Forecasting | Current-month run-rate projection |
| Investigation | Specialist cost-driver analysis and optimisation proposal generation |
| Governance | Human approval required before sandbox execution |
| Audit | Records usage ingestion, investigations, approvals and sandbox execution |
| API protection | Optional shared API key via `X-API-Key`; enforced when configured |
| Operations | Liveness, database readiness, request IDs, security response headers |

### Backend architecture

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

### Run the backend

Requirements: Python 3.11 or later.

```bash
python -m venv .venv
source .venv/bin/activate          # Windows PowerShell: .venv\Scripts\Activate.ps1

python -m pip install --upgrade pip
pip install -e ".[dev]"
cp .env.example .env
python -m scripts.seed_demo
uvicorn app.main:app --reload
```

Or with `make`: `make install seed run`.

| | URL |
|---|---|
| API base | `http://127.0.0.1:8000/api/v1` |
| Swagger UI | `http://127.0.0.1:8000/docs` |
| OpenAPI schema | `http://127.0.0.1:8000/openapi.json` |

The seed script creates illustrative model rates and usage records. It does not connect to live AI providers.

### Docker

```bash
docker build -t caimex-api .
docker run --rm -p 8000:8000 -v caimex_api_data:/data -e DATABASE_URL=sqlite:////data/caimex.db caimex-api
```

The API listens on port `8000` and keeps its SQLite database in the `caimex_api_data` volume. (`docker compose` runs the connected enterprise stack instead.) For a shared or production environment, configure PostgreSQL, TLS termination, managed secrets, backups, and an identity-aware authorisation layer.

### Endpoints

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
| POST | `/api/v1/optimisations/{id}/execute-sandbox` | Execute an approved proposal in the sandbox only |
| GET | `/api/v1/audit` | Paginated audit history |

Full request and response guidance: [`docs/API.md`](docs/API.md).

#### Example: ingest usage

```bash
curl -X POST http://127.0.0.1:8000/api/v1/usage \
  -H 'Content-Type: application/json' \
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

#### Example: governance workflow

1. `GET /api/v1/dashboard`: review spend and forecast.
2. `POST /api/v1/investigations/run`: identify cost drivers and create proposals.
3. `GET /api/v1/optimisations`: inspect recommendations.
4. `POST /api/v1/optimisations/{id}/approve` with `{"approved_by":"FinOps Lead"}`.
5. `POST /api/v1/optimisations/{id}/execute-sandbox` (returns `409` if not yet approved).
6. `GET /api/v1/audit`: review the recorded actions.

### Configuration

Copy `.env.example` to `.env`. Backend settings:

- `DATABASE_URL`: SQLite by default; use a PostgreSQL SQLAlchemy URL for a shared deployment.
- `CAIMEX_API_KEY`: if set, every `/api/v1` route requires `X-API-Key` with this value. Leave empty for local use only.
- `CORS_ORIGINS_RAW`: comma-separated trusted frontend origins.
- `ENVIRONMENT`: runtime environment label.

Never commit `.env`, API keys, production credentials, or real customer usage data.

## Quality checks and CI

GitHub Actions runs every suite on each push to `main` and every pull request: [`ci.yml`](.github/workflows/ci.yml) covers the web app and both Python services, and [`connected.yml`](.github/workflows/connected.yml) runs the end-to-end browser tests against the live backend.

**Connected service**

```bash
pip install -r backend/requirements-dev.txt
python -m backend.migrate && python -m backend.seed
python -m pytest backend/tests
ruff check backend
```

**Standalone API**

```bash
ruff check app tests scripts         # lint
ruff format --check app tests scripts
pytest -q                            # API and cost-engine tests (isolated temp database)
```

**Web app**

```bash
npm run typecheck      # tsc, strict
npm run lint           # ESLint incl. react-hooks rules
npm test               # 24 unit and API tests (reconciliation, engines, provider adapters with mocked HTTP)
npm run build          # production bundle
npm run e2e            # connected browser tests against the backend service (sign-in, investigation, approval, mobile)
npm run e2e:legacy     # 10 Playwright tests on the single-file build: navigation, filters, drawers, approval flow, budgets, mobile
npm run screenshots    # captures the 7 screenshots + contact sheet from the running build
```

Latest results: [`docs/TEST_RESULTS.md`](docs/TEST_RESULTS.md). Playwright uses the Chrome at `CHROME_PATH` (default `/usr/bin/google-chrome`); run `npx playwright install chromium` and unset it to use Playwright's bundled browser.

Screenshots live in `artifacts/devpost/screenshots/` (1440 × 960, captured from the running app).

## Data honesty

| Item | Status |
| --- | --- |
| Model prices (web app) | Real list prices from the OpenAI, Anthropic and Google pricing pages, retrieved 4 Dec 2026. Shown under *Rate card and sources*. Gemini cached-input prices were not listed, so cached tokens are priced at the input rate. |
| Model prices (backend seed) | Synthetic, illustrative rates. |
| Usage, budgets, departments, agents | Seeded demonstration data, labelled *Demo data* on every screen. |
| Evaluation scores, latency, labour benchmarks, platform costs | Demonstration values, stated as such where used. |
| Savings | Computed by re-pricing real token counts; labelled as estimates until verified. |
| Execution | Writes to the sandbox policy engine only. No provider or gateway configuration is changed. |
| Verification | A replay simulation on recorded token counts, labelled *Simulated replay*. |
| ROI | Cost, tasks and acceptance are measured; hours saved and value are estimated and labelled. |

## Limitations

- **Live usage ingestion** is not connected. Production would read provider usage and cost APIs (OpenAI organisation usage, Anthropic usage and cost reports, Google Cloud billing export) or an AI gateway's logs. All of these need organisation admin credentials.
- **Policy execution** stops at the sandbox. Applying routing changes needs a gateway or proxy that CAIMEX can write to (for example LiteLLM, Portkey or an in-house gateway) plus service credentials.
- **Free-form agent chat** needs a provider API key on the server. The adapters are tested against mocked responses; they have not been exercised against live endpoints in this build.
- **Evaluation scores** are demo values. Production would run the eval suites through the provider APIs before proposing a change.
- **Historical prices** are not modelled: the current rate card prices the whole year.
- **Authentication** (`backend/`) uses password login, signed bearer sessions, organisation scoping, separate approval and execution roles, persistent login throttling, and atomic first-admin setup. The standalone `app/` API uses an optional shared API key only, which is a deployment gate rather than user identity or role-based access control.
- **Infrastructure verification** covers SQLite in automated tests. Docker and PostgreSQL are configured but have not been verified at runtime in CI.
- **Rate-card maintenance** is a database task; production deployments should add versioned rate-card administration with effective dates.
- **Forecasts** are transparent run-rate projections (the web app's range widens from ±7.5% to ±15%), not statistical intervals.
- **Operations**: backup/restore, monitoring and rollback controls are needed before production use.
- The web app's JavaScript bundle is about 260 kB gzipped; route-level code splitting would reduce first load.

## Vision

Managing the cost of artificial intelligence should be as intelligent as the artificial intelligence itself. CAIMEX AI FinOps aims to let organisations adopt AI with confidence, control expenditure, cut waste and get the most value from every AI operation.

## License

Released under the [MIT License](LICENSE).
