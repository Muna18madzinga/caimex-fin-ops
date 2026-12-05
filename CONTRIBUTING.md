# Contributing

Thanks for helping improve CAIMEX AI FinOps.

## Setup

Follow [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md). In short:

```bash
make install     # Python and Node dependencies
make backend     # API on :8000   (terminal 1)
make web         # app on :5173   (terminal 2)
```

## Workflow

1. Branch from `main`: `feat/<topic>`, `fix/<topic>` or `docs/<topic>`.
2. Keep pull requests focused; one logical change each.
3. Run `make check` before pushing. CI runs the same checks, plus browser tests against a live backend.
4. Open a pull request using the template. A code owner reviews before merge.

## Conventions

- **Commits:** imperative mood, short subject line (`Add budget overrun alert`), body explaining why.
- **Python:** formatted and linted with Ruff (`make format`). Type hints on public functions.
- **TypeScript:** strict mode, ESLint clean. Shared domain logic belongs in `src/core/` and must stay framework-free.
- **Database:** every schema change ships with an Alembic migration in `backend/alembic/versions/`.
- **Data honesty:** anything estimated or synthetic must be labelled as such in the UI and API.
- **Tests:** new behaviour comes with tests: `backend/tests/` for the API, `*.test.ts` for TypeScript, `tests/e2e/` for user journeys.
