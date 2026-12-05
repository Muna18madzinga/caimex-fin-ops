# CAIMEX AI FinOps

> The Nexus Enterprises figures and evaluations are reproducible synthetic demonstration data. Approval, budgets, investigations and audit records are persisted by the FastAPI service. Sandbox execution does not change live provider settings. See [local setup and verification](docs/INTEGRATION.md).

**Control AI costs. Maximise AI value.**

CAIMEX monitors, predicts and optimises enterprise AI expenditure. It does more than chart a provider bill: five specialised agents explain *why* spend moved, test cheaper models against quality floors, forecast the budget impact, and route every consequential change through human approval before it is executed and verified.

The demo runs on **Nexus Enterprises**, a fictional company with 15 production AI agents across 7 departments, 3 providers and 10 models, from December 2025 to November 2026.

![Autonomous investigation](artifacts/devpost/screenshots/04-autonomous-investigation.png)

## The problem

Organisations are deploying AI models, APIs and autonomous agents to automate tasks and make decisions. Every API request, model interaction, automated workflow and reasoning step adds to the bill. Once a business runs several AI systems, it becomes hard to see where the money goes, predict next month's spend, or tell whether the spend is producing real value.

Most monitoring tools report how much has been spent. They don't explain why costs are rising or what to do about it.

## Questions it answers

- Why are our AI costs increasing?
- Which agents and models consume the most resources?
- Where are we spending money unnecessarily?
- What will our AI expenditure look like next month?
- Can we get the same outcomes at a lower cost?
- What measurable business value are we getting from AI?

## The demo story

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

## Screens

| Screen | What it does |
| --- | --- |
| Executive overview | Spend, tasks, cost per task, identified savings, budget utilisation, 12-month trend vs budget, provider and department split, budget warnings, opportunities, agent activity. Period filter. |
| Agent intelligence | The five CAIMEX agents with purpose, tools, permissions and activity history; registry of 15 production agents with model, token cost split, tasks, unit cost and anomalies; per-agent drawer with daily spend and model history. |
| Usage analytics | Filters for date range, provider, model and agent; spend by provider over time, token mix including reasoning tokens, model comparison, department and project costs, request trend, paginated usage records with a cost-calculation drawer. |
| Cost investigation | The nine-step timeline above, with each step labelled *Computed from usage*, *Estimate*, *Proposed*, *Human decision*, *Executed in sandbox* or *Simulated replay*. Optional free-form agent chat when a model provider key is set. |
| Forecast & budgets | Bottom-up forecast, actual vs forecast chart, scenario analysis (toggle optimisations, adoption growth), editable departmental budgets, predicted overruns, budget alerts. |
| AI return on investment | Operating cost (measured), business value and hours saved (estimated), ROI by department and use case, productivity, value-model assumptions. |
| Optimisation centre | Detected inefficiencies, alternative models, expected savings, quality and risk assessment, approve/reject with audit comments, sandbox execution, replay verification, optimisation history with measured savings. |

## Architecture

```
src/core/                 Framework-free TypeScript, shared by the UI and the API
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

## Data honesty

| Item | Status |
| --- | --- |
| Model prices | Real list prices from the OpenAI, Anthropic and Google pricing pages, retrieved 4 Dec 2026. Shown under *Rate card and sources*. Gemini cached-input prices were not listed, so cached tokens are priced at the input rate. |
| Usage, budgets, departments, agents | Seeded demonstration data, labelled *Demo data* on every screen. |
| Evaluation scores, latency, labour benchmarks, platform costs | Demonstration values, stated as such where used. |
| Savings | Computed by re-pricing real token counts; labelled as estimates until verified. |
| Execution | Writes to the in-app sandbox policy engine only. No provider or gateway configuration is changed. |
| Verification | A replay simulation on recorded token counts, labelled *Simulated replay*. |
| ROI | Cost, tasks and acceptance are measured; hours saved and value are estimated and labelled. |

## Run it

```bash
npm install
npm run dev            # API on :8787 and app on :5173
```

Optional: copy `.env.example` to `.env` and set one of `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` or `GEMINI_API_KEY` to enable the free-form agent chat. The API server reads `.env` on start.

Production build: `npm run build && npm run preview` (with `npm run start:api` in another terminal).

## Quality checks

```bash
npm run typecheck      # tsc, strict
npm run lint           # ESLint incl. react-hooks rules
npm test               # 24 unit and API tests (reconciliation, engines, provider adapters with mocked HTTP)
npm run e2e            # 10 Playwright tests: navigation, filters, drawers, investigation and approval flow, rejection, budgets, notifications, mobile
npm run screenshots    # captures the 7 Devpost images + contact sheet from the running build
```

Latest results: [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md). Playwright uses the Chrome at `CHROME_PATH` (default `/usr/bin/google-chrome`); run `npx playwright install chromium` and unset it to use Playwright's bundled browser.

## Devpost assets

- `artifacts/devpost/screenshots/01-executive-dashboard.png` … `07-optimisation-centre.png` (1440 × 960, captured from the running app)
- `artifacts/devpost/contact-sheet.png` (internal review only)

## Limitations and integrations that need credentials

- **Live usage ingestion** is not connected. Production would read provider usage and cost APIs (OpenAI organisation usage, Anthropic usage and cost reports, Google Cloud billing export) or an AI gateway's logs. All of these need organisation admin credentials.
- **Policy execution** stops at the sandbox. Applying routing changes needs a gateway or proxy that CAIMEX can write to (for example a LiteLLM, Portkey or in-house gateway) plus service credentials.
- **Free-form agent chat** needs a provider API key on the server. The adapters are tested against mocked responses; they have not been exercised against live endpoints in this build.
- **Evaluation scores** are demo values. Production would run the eval suites through the provider APIs before proposing a change.
- **Historical prices** are not modelled: the current rate card prices the whole year.
- **Authentication** uses password login, signed bearer sessions, organisation scoping, separate approval and execution roles, persistent login throttling, and atomic first-admin setup.
- **Infrastructure verification** covers SQLite in local tests. Docker and PostgreSQL are configured but were not available for runtime verification in this environment.
- **Forecast range** is a planning heuristic (±7.5% widening to ±15%), not a statistical interval.
- The JavaScript bundle is about 260 kB gzipped; route-level code splitting would reduce first load.

## Vision

Managing the cost of artificial intelligence should be as intelligent as the artificial intelligence itself. CAIMEX AI FinOps aims to let organisations adopt AI with confidence, control expenditure, cut waste and get the most value from every AI operation.

