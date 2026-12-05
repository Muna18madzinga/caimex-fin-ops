# Running CAIMEX locally

The checked-in Nexus Enterprises dataset is synthetic. Its prices and evaluation scores are demonstration inputs. The backend stores usage, investigations, governance decisions, budgets and audit events. Node handles optional provider chat. Sandbox execution writes only CAIMEX records.

This is a single-organisation demo. Reads are open within the demo service and writes use one shared token. It does not provide individual sign-in, role-based access or tenant isolation.

## Python and Node development

Use Python 3.12 and Node 22. From the repository root:

```sh
python -m venv .venv
```

Activate with `.venv\\Scripts\\Activate.ps1` in PowerShell or `source .venv/bin/activate` in bash, then run:

```sh
python -m pip install -r backend/requirements-dev.txt
python -m backend.migrate
python -m backend.seed
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In another terminal:

```sh
npm ci
npm run dev
```

Set `CAIMEX_DEMO_TOKEN` to a locally generated secret before using write actions. The UI will ask for the token. API documentation is at `/docs` on the Python service. Optional provider chat requires one provider key and the same demo token. Do not use customer data in the demo.

## Containers

Copy `.env.example` to `.env`, set `CAIMEX_DB_PASSWORD` to a URL-safe password, set unique random values of at least 32 characters for `AUTH_SIGNING_SECRET` and `CAIMEX_BOOTSTRAP_TOKEN`, then run `docker compose up --build`. The backend migrates and seeds the synthetic fixture at startup by default. Set `CAIMEX_SEED_DEMO=0` to start with an empty ledger. The web UI listens on `127.0.0.1:5173`.

## Verification

```sh
python -m pytest backend/tests
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e
```

Python is the authority for persisted financial and approval data. The Node chat service uses read-only analytical tools over the synthetic fixture. Approval is required before sandbox execution. Sandbox verification is a reproducible simulated replay and is labelled as such.
