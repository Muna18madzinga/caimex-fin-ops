<div align="center">

# CAIMEX AI FinOps

**Control AI costs. Maximise AI value.**

Autonomous cost intelligence for enterprise AI: explain *why* spend moved, find cheaper models that still meet quality targets, forecast the budget impact, and put every change through human approval.

[![CI](https://github.com/Muna18madzinga/caimex-fin-ops/actions/workflows/ci.yml/badge.svg)](https://github.com/Muna18madzinga/caimex-fin-ops/actions/workflows/ci.yml)
[![E2E](https://github.com/Muna18madzinga/caimex-fin-ops/actions/workflows/e2e.yml/badge.svg)](https://github.com/Muna18madzinga/caimex-fin-ops/actions/workflows/e2e.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)

![CAIMEX autonomous cost investigation](artifacts/devpost/screenshots/04-autonomous-investigation.png)

</div>

## Why CAIMEX

Every API call, agent step and reasoning token adds to the AI bill. Once an organisation runs dozens of agents across several providers, nobody can say where the money goes, what next month will cost, or whether the spend is worth it. Existing tools report *how much* was spent. CAIMEX explains *why*, and what to do about it.

| Question | How CAIMEX answers it |
| --- | --- |
| Why are our AI costs rising? | Anomaly detection and change attribution down to agent, model and configuration change |
| Where are we overspending? | Detection rules for model over-provisioning, broken prompt caching and excess reasoning |
| Can we get the same outcome for less? | Re-prices real token counts on alternative models, checked against quality and latency floors |
| What will next month cost? | Bottom-up forecast with scenarios and per-department budget overruns |
| Is AI paying off? | Measured cost and tasks; estimated hours saved and value, clearly labelled |

## How it works: a real investigation

In November, Nexus Enterprises' AI spend rose **40.1%** ($178.2k → $249.6k). One click runs the investigation:

1. **Detect**: daily spend left its expected range on 3 November and stayed out for 28 days.
2. **Attribute**: the Support Triage Agent explains 81% of the increase; Contract Review 17%.
3. **Diagnose**: a release switched triage from Claude Haiku 5.5 to GPT-6 Astra with high reasoning effort (cost per ticket ×315), and a template change broke prompt caching for contract review.
4. **Evaluate**: six alternative models are re-priced on the agent's real token counts against a 95% accuracy floor and a 2.5 s latency SLA.
5. **Recommend**: tiered routing plus a cache fix saves **$80.4k a month**; December's forecast falls from $280.5k to $197.5k.
6. **Govern**: a FinOps manager approves with an audit comment; a *different* approver executes in the sandbox.
7. **Verify**: 28 days of recorded traffic are replayed under the new policy to confirm the savings.

Every step is labelled with its evidence type: *Computed from usage*, *Estimate*, *Human decision*, *Executed in sandbox* or *Simulated replay*.

## Features

- **Executive overview**: spend, cost per task, savings identified, budget utilisation, 12-month trend.
- **Agent intelligence**: registry of 15 production agents with token-cost split, unit cost and anomalies; five CAIMEX agents with tools, schedules and permissions.
- **Usage analytics**: filter by date, provider, model and agent; token mix including reasoning tokens; per-record cost breakdown.
- **Cost investigation**: the evidence timeline above, plus optional free-form chat with an LLM that calls CAIMEX analytics as tools.
- **Forecast and budgets**: scenarios, editable departmental budgets, overrun alerts.
- **ROI**: by department and use case, with value-model assumptions shown.
- **Optimisation centre**: approve, reject, execute and verify, with full history and measured savings.
- **Enterprise controls**: organisation-scoped data, five roles, separation of duties, audited decisions, throttled sign-in.

<details>
<summary><b>Screenshots</b></summary>

| | |
| --- | --- |
| ![Executive dashboard](artifacts/devpost/screenshots/01-executive-dashboard.png) | ![Agent intelligence](artifacts/devpost/screenshots/02-ai-agent-intelligence.png) |
| ![Usage analytics](artifacts/devpost/screenshots/03-ai-usage-analytics.png) | ![Forecast and budgets](artifacts/devpost/screenshots/05-forecasting-budget.png) |
| ![ROI analytics](artifacts/devpost/screenshots/06-ai-roi-analytics.png) | ![Optimisation centre](artifacts/devpost/screenshots/07-optimisation-centre.png) |

</details>

## Architecture

```mermaid
flowchart LR
    user([Browser]) --> web["web<br/>React 19 · nginx"]
    web -- "/api/v1" --> backend["backend<br/>FastAPI · SQLAlchemy · Alembic"]
    web -- "/api/ai" --> node["AI gateway<br/>Node · tool-use loop"]
    backend --> db[(PostgreSQL)]
    node -- "ledger context<br/>(user's token)" --> backend
    node -. optional .-> llm{{Anthropic · OpenAI · Gemini}}
```

- **backend/**: the system of record. Identity and roles, organisation-scoped usage ledger, server-side pricing, analytics, investigations, budgets and governance, with versioned migrations.
- **src/**: the React app. `src/core/` holds framework-free TypeScript domain engines (pricing, investigation, optimisation, forecast, ROI) shared with the AI gateway.
- **server/**: the AI gateway. Provider-neutral adapters, a tool-use loop over CAIMEX analytics, and token metering on the same rate card.

**One source of truth.** Every figure is computed from the same usage records, and every record's cost is its token counts multiplied by the rate card. Change a price and the whole application re-prices.

More detail: [Architecture and security model](docs/ARCHITECTURE.md) · [API reference](docs/API.md)

## Quick start

**Docker (recommended):**

```bash
git clone https://github.com/Muna18madzinga/caimex-fin-ops.git
cd caimex-fin-ops
cp .env.example .env     # fill in the secrets: openssl rand -hex 32
docker compose up --build
```

Open **http://127.0.0.1:5173**, choose **Set up a new organisation**, and create the administrator with your `CAIMEX_BOOTSTRAP_TOKEN`. The synthetic Nexus Enterprises dataset is loaded automatically.

**Local development** (Python 3.12, Node 22):

```bash
make install
make backend      # terminal 1: API on :8000, Swagger at /docs
make web          # terminal 2: app on :5173
```

See the [development guide](docs/DEVELOPMENT.md) for configuration, migrations and test commands.

## Tech stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript (strict), Vite, Tailwind CSS 4, Recharts, Zustand, React Router |
| Backend | Python 3.12, FastAPI, Pydantic, SQLAlchemy 2, Alembic |
| AI gateway | Node 22, Anthropic Messages, OpenAI Responses and Gemini APIs |
| Data | PostgreSQL 16 (Docker), SQLite (development and tests) |
| Infrastructure | Docker Compose, nginx, GitHub Actions, Dependabot |
| Quality | Pytest, Vitest, Playwright, Ruff, ESLint |

## Testing

CI runs on every pull request: Python lint, format and tests; TypeScript type check, lint and unit tests; production build; Docker image builds; and Playwright browser journeys against a live backend (sign-in, investigation, approval, rejection, budgets, mobile).

```bash
make check    # lint + unit/API tests + build
make e2e      # browser tests against a running backend
```

## Project structure

```text
├── backend/             FastAPI service: auth, ledger, analytics, governance
│   ├── alembic/         database migrations
│   └── tests/           API, auth, governance and service tests
├── server/              Node AI gateway: provider adapters and tool-use loop
├── src/
│   ├── core/            shared domain engines (pricing, investigation, forecast, ROI)
│   ├── pages/           application screens
│   ├── components/      UI components and charts
│   └── state/           API client and client state
├── tests/e2e/           Playwright browser tests
├── docker/              web and AI gateway images, nginx config
├── docs/                architecture, API and development guides
└── scripts/             demo-data export and screenshot capture
```

## Data transparency

| Item | Status |
| --- | --- |
| Model prices | Real list prices from the OpenAI, Anthropic and Google pricing pages, retrieved 4 Dec 2026. Gemini cached-input prices were not listed, so cached tokens are priced at the input rate. |
| Usage, departments, agents, budgets | Synthetic demonstration data (Nexus Enterprises, Dec 2025 to Nov 2026), labelled *Demo data* in the UI. |
| Evaluation scores, latency, labour benchmarks | Demonstration values, labelled where used. |
| Savings | Computed by re-pricing real token counts; labelled as estimates until verified. |
| Execution | Sandbox only. No provider or gateway configuration is changed. |

## Roadmap

- Live usage connectors (provider usage and cost APIs, AI-gateway logs).
- Policy execution through a writable AI gateway (LiteLLM, Portkey) with rollback.
- SSO (OIDC/SAML) and SCIM provisioning.
- Versioned rate cards with effective dates.
- Observability: structured logs, metrics and tracing.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Please report security issues privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
