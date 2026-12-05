# Running CAIMEX locally

The checked-in Nexus Enterprises dataset is synthetic. Its prices and evaluation scores are demonstration inputs. The backend stores usage, investigations, governance decisions, budgets and audit events. Node handles optional provider chat. Sandbox execution writes only CAIMEX records.

The service supports user accounts, organisation-scoped ledger records, signed bearer sessions and five roles. The initial tenant is provisioned once with a setup token. Organisation administrators can create users and assign roles in **Settings & integrations**. Sandbox execution does not alter provider settings.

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

Set `AUTH_SIGNING_SECRET`, `CAIMEX_BOOTSTRAP_TOKEN`, and `CAIMEX_ORG_PROVISIONING_TOKEN` to distinct random values of at least 32 characters in the backend environment. On first setup, choose **Set up a new organisation** and create the initial administrator using the one-time bootstrap token. Later sessions use email and password. Provision additional organisations through the protected `POST /api/v1/auth/organizations` endpoint with the provisioning token in `x-caimex-org-provisioning-token`. Optional provider chat requires a provider key and an authenticated session. API documentation is at `/docs` on the Python service. The included rate card and evaluation scores are still demonstration inputs.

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

Python is the authority for persisted financial and approval data. Node chat reads the authenticated organisation ledger through the FastAPI context endpoint. Synthetic rows are marked as demonstration data. Approval is required before sandbox execution. Sandbox verification reprices persisted usage and remains a simulation rather than a live provider change.
