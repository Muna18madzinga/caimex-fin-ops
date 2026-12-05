# Test results

Verification run on 2026-12-05 against the integrated CAIMEX branch.

## Automated checks

| Check | Result |
| --- | --- |
| TypeScript type check | Pass |
| ESLint | Pass |
| Vitest | 30 tests passed across 4 files |
| Production React build | Pass |
| FastAPI / service tests | 12 tests passed |
| Ruff | Pass |
| Python compile check | Pass |
| SQLite migrations | Fresh database upgraded twice successfully through revision `0005_bootstrap_claim` |
| Connected authenticated Playwright journey | 1 passed |
| Static dashboard Playwright journeys | 10 passed |

The connected browser journey covers initial organisation setup, login, second-tenant provisioning and empty-ledger isolation, duplicate bootstrap rejection, user and role creation through the admin Settings screen, role restrictions, cost investigation, reports, approval, separation-of-duties execution, replay verification, mobile navigation and session restoration. It uses a fresh SQLite database and seeded synthetic fixture.

The static dashboard journey covers module navigation, reconciled overview totals, usage filters and transaction details, investigation and sandbox verification, rejection, budget editing, notifications, agent history, ROI labelling and mobile navigation.

`test_bootstrap_claim_allows_only_one_concurrent_initial_admin` issues eight concurrent setup attempts against SQLite and verifies one succeeds while seven receive conflict responses. Authentication tests also exercise persisted throttling across parallel sessions.

## CI coverage

`.github/workflows/ci.yml` runs frontend type checking, lint, unit tests, production build, and the static browser suite. It also runs database migrations and seeding, backend tests, Python compilation and Ruff. `.github/workflows/connected.yml` runs the authenticated browser suite with isolated test credentials.

Both workflows are installed on the GitHub feature branch `codex/enterprise-ready`. Hosted runs completed successfully: **Verify CAIMEX** runs 1 and 2 passed, and **Connected enterprise browser test** run 1 passed. The backend, frontend, static browser, and authenticated browser jobs all reported success.

## Limits of this verification

- Runtime verification used SQLite. Docker and PostgreSQL are configured, but their executables were unavailable here; a live PostgreSQL migration and container startup remain unverified.
- The bundled Nexus usage, rate card and evaluation data are synthetic demonstration inputs. Provider prices are not refreshed from live billing APIs.
- Optimisation execution and replay stay in CAIMEX’s sandbox and do not modify a production provider gateway.
- Provider chat adapters use mocked provider responses in automated tests. No live provider key was supplied for an external call.
