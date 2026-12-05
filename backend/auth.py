import os
import secrets

from fastapi import Header, HTTPException


def require_write_access(x_caimex_token: str = Header(default="")) -> None:
    token = os.getenv("CAIMEX_DEMO_TOKEN")
    if not token:
        raise HTTPException(503, "Demo writes require a configured CAIMEX_DEMO_TOKEN")
    if not secrets.compare_digest(token.encode(), x_caimex_token.encode()):
        raise HTTPException(401, "A valid CAIMEX demo token is required")

