# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-05

### Added
- React web app: executive overview, agent intelligence, usage analytics, cost investigation, forecast and budgets, ROI, optimisation centre, reports and settings.
- Five deterministic CAIMEX agents with defined tools, schedules and permissions.
- FastAPI backend as system of record: organisation-scoped usage ledger, server-side pricing, analytics, forecast, ROI, persisted investigations and governance.
- Authentication: scrypt password hashing, signed bearer sessions, five roles, separation of duties for execution, atomic first-admin bootstrap, persistent sign-in throttling.
- Alembic migrations; PostgreSQL in Docker, SQLite for development.
- Node AI gateway with Anthropic, OpenAI and Gemini adapters and a metered tool-use loop.
- Docker Compose stack (PostgreSQL, backend, AI gateway, nginx-served web app) with health checks.
- CI: type checking, linting, unit, API and browser tests, production build.
