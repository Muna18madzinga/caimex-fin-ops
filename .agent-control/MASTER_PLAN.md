# CAIMEX build plan

The GitHub checkout at `f32959e` is the baseline. Its React code provides a reproducible synthetic demonstration and its Node API is the optional provider adapter. FastAPI owns persisted usage, identity, investigations, approvals, budgets, and audit events.

1. Export the existing deterministic fixture and seed it into SQLite or PostgreSQL.
2. Implement versioned FastAPI reads, ingestion, investigations and financial calculations.
3. Persist approval, sandbox and budget transitions with authenticated writes.
4. Hydrate React from backend data, retain explicit demo labels and show service failures.
5. Add tenant-scoped login, user and role administration, atomic first-admin setup, and persistent login throttling.
6. Verify tests, builds, migrations, seed, API calls, desktop and mobile browser journeys.
7. Have an independent reviewer inspect evidence and reject any failed gate.

The owner authorised a feature-branch push. Preserve `main` and remote history; do not force-push. The workflow files were added through the connected GitHub integration after the Git credential rejected workflow-file changes. Hosted CI and browser runs passed.
