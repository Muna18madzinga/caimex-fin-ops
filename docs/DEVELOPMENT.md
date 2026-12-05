# Development guide

## Prerequisites

- Python 3.12
- Node.js 22
- Docker (optional, for the full stack with PostgreSQL)

## Environment

```bash
cp .env.example .env
```

Generate distinct random values of at least 32 characters for the three secrets:

```bash
openssl rand -hex 32   # run once each for AUTH_SIGNING_SECRET, CAIMEX_BOOTSTRAP_TOKEN, CAIMEX_ORG_PROVISIONING_TOKEN
```

| Variable | Used by | Purpose |
| --- | --- | --- |
| `AUTH_SIGNING_SECRET` | backend | Signs bearer tokens |
| `CAIMEX_BOOTSTRAP_TOKEN` | backend | One-time creation of the first administrator |
| `CAIMEX_ORG_PROVISIONING_TOKEN` | backend | Provisioning further organisations |
| `CAIMEX_DATABASE_URL` | backend | SQLAlchemy URL; defaults to local SQLite |
| `CAIMEX_SEED_DEMO` | backend | `1` loads the synthetic Nexus Enterprises dataset at start-up |
| `CAIMEX_DB_PASSWORD` | Docker Compose | PostgreSQL password |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` | node | Optional; enables free-form agent chat |

## Option A: Docker Compose

```bash
docker compose up --build
```

Starts PostgreSQL, the backend (migrates and seeds on start-up), the Node AI gateway and the web app at **http://127.0.0.1:5173**. Set `CAIMEX_SEED_DEMO=0` to start with an empty ledger.

## Option B: Local processes

Backend:

```bash
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\Activate.ps1
pip install -r backend/requirements-dev.txt
python -m backend.migrate
python -m backend.seed
uvicorn backend.main:app --reload --port 8000
```

Web app and Node AI gateway, in a second terminal:

```bash
npm ci
npm run dev            # web on :5173, AI gateway on :8787; /api/v1 is proxied to :8000
```

Or use the Makefile: `make install`, then `make backend` and `make web` in separate terminals.

## First sign-in

Open the app, choose **Set up a new organisation**, and create the administrator with `CAIMEX_BOOTSTRAP_TOKEN`. Further users and roles are managed under **Settings & integrations**.

## Tests and checks

| Command | What it runs |
| --- | --- |
| `make check` | Everything below except browser tests |
| `python -m pytest` | Backend API, auth, governance and service tests |
| `ruff check backend && ruff format --check backend` | Python lint and formatting |
| `npm run typecheck` | TypeScript, strict |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit and API tests |
| `npm run build` | Production bundle |
| `npm run e2e` | Playwright against the running backend (sign-in, investigation, approval, mobile) |
| `npm run e2e:legacy` | Playwright against the single-file build |

Playwright uses `CHROME_PATH` if set; otherwise run `npx playwright install chromium`.

## Database migrations

Schema changes go through Alembic. Add a revision under `backend/alembic/versions/` following the existing numbering (`0006_<change>.py`, with `down_revision` set to the previous revision), then apply it:

```bash
python -m backend.migrate
```

The backend also runs pending migrations automatically at start-up (disable with `CAIMEX_AUTO_INIT=0`).

## Regenerating the demo dataset

The backend fixture is exported from the same TypeScript generator the UI uses:

```bash
npm run data:export    # writes backend/demo.json.gz
```

## Screenshots

```bash
npm run screenshots    # captures artifacts/devpost/screenshots/*.png from a running build
```
