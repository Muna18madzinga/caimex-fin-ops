# Architecture and trust boundaries

## Request lifecycle

1. A workload integration or operator sends a request to the versioned FastAPI layer.
2. Pydantic schemas validate the payload and reject invalid token counts or malformed fields.
3. The usage service resolves an active model rate and deterministically calculates input, cached-input, output and reasoning-token costs.
4. SQLAlchemy persists the usage record and its audit event.
5. Analytics services aggregate persisted ledger data for the executive dashboard and monthly run-rate forecast.
6. The investigation orchestrator calls specialist cost-insight and optimisation components.
7. Candidate recommendations are stored as pending proposals. A named human approver must approve a proposal before sandbox execution is allowed.
8. Governed actions are written to the audit history.

## Components

- **API layer (`app/main.py`)**: HTTP contracts, validation boundaries, request IDs, CORS, health/readiness and workflow endpoints.
- **Security (`app/core/security.py`)**: optional API-key gate for business endpoints. It is deliberately documented as a basic integration gate, not full enterprise identity or RBAC.
- **Persistence (`app/database.py`, `app/models.py`)**: SQLAlchemy session management and usage, rate-card, proposal and audit entities.
- **Pricing (`app/services/costing.py`)**: deterministic token-level pricing using the configured rate card.
- **Analytics (`app/services/analytics.py`)**: spend, usage, cost-per-task and monthly run-rate calculations.
- **Agents (`app/agents/`)**: bounded analysis components. Their outputs are advisory; deterministic workflow and status checks enforce approval requirements.

## Data model

- `usage_records`: timestamped usage, organization, department, project, agent, provider, model, token counts, workload metrics and calculated cost.
- `model_rates`: provider/model rate-card values, quality score, latency and active state.
- `optimisation_proposals`: current and recommended models, estimated costs/savings, quality floor, rationale and workflow status.
- `audit_events`: actor, action, entity reference, timestamp and structured details.

## Governance and safety boundary

The current implementation does not call model providers to change routing, alter provider accounts, or execute production changes. An optimisation proposal is an estimate based on the available rate card and observed aggregate usage. It must be evaluated against representative workload samples before any production decision. Sandbox execution only changes the proposal state and writes an audit event.

## Production hardening roadmap

1. Introduce Alembic migrations and managed PostgreSQL.
2. Add OIDC/JWT authentication, role-based permissions, tenant isolation and separation of approver duties.
3. Version rate cards with effective dates and approval history.
4. Add provider-specific telemetry adapters, retries, idempotency keys and dead-letter handling.
5. Validate proposals using workload replay, evaluation suites, latency SLAs and rollback plans.
6. Add structured logs, metrics, tracing, alerting, encrypted backups and tested restore procedures.
