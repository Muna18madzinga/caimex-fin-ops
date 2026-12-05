# Decisions

- Existing GitHub history and the React design remain the foundation.
- FastAPI owns persisted financial and governance records. Node serves optional LLM calls.
- Synthetic Nexus Enterprises records are reproducible and must carry a demo label.
- The sandbox never changes live provider settings.
- An independent judge decides release readiness from observed evidence.
- First-administrator setup uses a unique database claim so simultaneous setup requests cannot create multiple initial admins.
- Failed-login throttles and tenant users are persisted in the same database and enforced server-side.
- The connected application provides user and role administration only to organisation administrators.
- The current acceptance target is a controlled pilot using labelled synthetic pricing/evaluations and sandbox-only changes; production use requires live financial sources, a verified PostgreSQL deployment and an authorised provider integration.
