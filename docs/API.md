# API reference

All business endpoints are versioned under `/api/v1`. Interactive request schemas and response models are published at `/docs` and `/openapi.json`.

## System

- `GET /health` — liveness response with service version and environment.
- `GET /ready` — verifies that the configured database can execute a simple query; returns `503` if unavailable.

## Executive analytics

- `GET /api/v1/dashboard` — returns `summary`, `forecast`, `spend_by_model`, and `spend_by_agent`.
- Optional `from` and `to` ISO-8601 timestamps filter summary and breakdown metrics. The start must not be later than the end. Forecast remains the current-month projection.

## Usage ledger

- `POST /api/v1/usage` — validates and prices a usage event using the active model rate card, persists it, and records an audit event. Cached input tokens cannot exceed total input tokens.
- `GET /api/v1/usage` — returns `{items,total,limit,offset}`. Supports `limit` (1–500), `offset`, `department`, `agent`, `model`, `from`, and `to` filters.

Example request:

```json
{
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
}
```

## Model governance

- `GET /api/v1/rates` — active rate card.
- `POST /api/v1/investigations/run` — runs the cost-investigation workflow and generates advisory proposals.
- `GET /api/v1/optimisations?status=awaiting_approval` — lists proposals, optionally filtered by status.
- `POST /api/v1/optimisations/{id}/approve` — records a named approver. Only pending proposals can be approved.
- `POST /api/v1/optimisations/{id}/execute-sandbox` — requires approved status and records sandbox execution. It never changes production routing.

Approval request:

```json
{"approved_by": "FinOps Lead"}
```

## Audit

- `GET /api/v1/audit?limit=100&offset=0` — paginated audit events, including usage ingestion, investigation completion, approvals and sandbox execution.

## API key

When `CAIMEX_API_KEY` is configured, send `X-API-Key: <configured-value>` on all `/api/v1` requests. `/health`, `/ready`, and `/docs` remain available for service operations and API discovery. Use a proper identity provider and role-based authorisation for multi-user production deployments.

## Request tracing and errors

The API accepts an optional `X-Request-ID`; otherwise it generates one. The response echoes the ID. Unexpected server errors return a generic message and request ID rather than internal exception details. Validation errors return `422`; missing resources return `404`; invalid workflow transitions return `409`; missing/invalid API keys return `401`.
