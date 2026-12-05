# Security policy

## Reporting a vulnerability

Please **do not** open a public issue. Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/Muna18madzinga/caimex-fin-ops/security/advisories/new).

Include the affected component, steps to reproduce and the impact. We aim to acknowledge reports within 3 working days.

## Scope

In scope: the backend API (`backend/`), the AI gateway (`server/`), the web app (`src/`) and the Docker deployment configuration.

## Security design

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#security-model) for authentication, tenant isolation, roles, separation of duties and sign-in throttling.

## Handling secrets

- Never commit `.env` files, API keys or real customer usage data.
- `AUTH_SIGNING_SECRET`, `CAIMEX_BOOTSTRAP_TOKEN` and `CAIMEX_ORG_PROVISIONING_TOKEN` must be distinct random values of at least 32 characters.
- Rotate `AUTH_SIGNING_SECRET` to invalidate all sessions.
