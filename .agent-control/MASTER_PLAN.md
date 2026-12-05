# CAIMEX build plan

The GitHub checkout at `f32959e` is the baseline. Its Node and React code provides a reproducible synthetic demonstration and an optional LLM endpoint. The new FastAPI service owns persisted usage, investigations, approvals, budgets and audit events. Node remains the optional provider adapter.

1. Export the existing deterministic fixture and seed it into SQLite or PostgreSQL.
2. Implement versioned FastAPI reads, ingestion, investigations and financial calculations.
3. Persist approval, sandbox and budget transitions with authenticated writes.
4. Hydrate React from backend data, retain explicit demo labels and show service failures.
5. Verify tests, builds, migrations, seed, API calls and browser journeys.
6. Have an independent reviewer inspect evidence and reject any failed gate.

GitHub changes remain local until the owner explicitly authorises a push.
