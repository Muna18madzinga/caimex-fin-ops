"""Organisation-scoped bearer authentication and account provisioning."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import ForeignKey, Integer, String, UniqueConstraint, case, delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Mapped, Session, mapped_column

from .analytics import totals
from .database import Base, get_db
from .models import Usage
from .seed import load_fixture

Role = Literal["org_admin", "finops_manager", "ai_engineer", "financial_analyst", "auditor"]
ROLES = {"org_admin", "finops_manager", "ai_engineer", "financial_analyst", "auditor"}


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(nullable=False)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (UniqueConstraint("email", name="uq_users_email"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), nullable=False, index=True)
    email: Mapped[str] = mapped_column(nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(nullable=False)
    role: Mapped[str] = mapped_column(nullable=False)
    active: Mapped[bool] = mapped_column(default=True, nullable=False)


class LoginThrottle(Base):
    __tablename__ = "login_throttles"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    window_started: Mapped[int] = mapped_column(Integer, nullable=False)
    failures: Mapped[int] = mapped_column(Integer, nullable=False)
    last_attempt: Mapped[int] = mapped_column(Integer, nullable=False, index=True)


class BootstrapClaim(Base):
    """Unique first-run marker so concurrent setup requests cannot race."""

    __tablename__ = "bootstrap_claims"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)


class Principal(BaseModel):
    user_id: str
    organization_id: str
    role: Role
    email: str


class BootstrapInput(BaseModel):
    bootstrap_token: str = Field(min_length=1, max_length=500)
    organization: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=12, max_length=256)


class LoginInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


class OrganizationProvisionInput(BaseModel):
    organization: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=12, max_length=256)


class UserCreateInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=256)
    role: Role


router = APIRouter(prefix="/api/v1/auth", tags=["authentication"])
Db = Annotated[Session, Depends(get_db)]
_LOGIN_WINDOW_SECONDS = 15 * 60
_LOGIN_MAX_FAILURES = 5


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _signing_secret() -> bytes:
    secret = os.getenv("AUTH_SIGNING_SECRET", "")
    if len(secret) < 32:
        raise HTTPException(503, "AUTH_SIGNING_SECRET must contain at least 32 characters")
    return secret.encode()


def _password_hash(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${_b64(salt)}${_b64(derived)}"


_dummy_password_hash = _password_hash("not-a-real-user-password-value")


def _verify_password(password: str, encoded: str) -> bool:
    try:
        scheme, salt_text, expected_text = encoded.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = base64.urlsafe_b64decode(salt_text + "=" * (-len(salt_text) % 4))
        expected = base64.urlsafe_b64decode(expected_text + "=" * (-len(expected_text) % 4))
        actual = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def issue_token(user: User) -> str:
    header = _b64(b'{"alg":"HS256","typ":"JWT"}')
    claims = _b64(
        json.dumps(
            {
                "sub": user.id,
                "org": user.organization_id,
                "role": user.role,
                "email": user.email,
                "iat": int(time.time()),
                "exp": int(time.time()) + 8 * 60 * 60,
            },
            separators=(",", ":"),
        ).encode()
    )
    unsigned = f"{header}.{claims}"
    signature = _b64(hmac.new(_signing_secret(), unsigned.encode(), hashlib.sha256).digest())
    return f"{unsigned}.{signature}"


def decode_token(token: str) -> Principal:
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(401, "Invalid bearer token")
    unsigned = f"{parts[0]}.{parts[1]}"
    expected = _b64(hmac.new(_signing_secret(), unsigned.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(expected, parts[2]):
        raise HTTPException(401, "Invalid bearer token")
    try:
        claims = json.loads(base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)))
        if int(claims["exp"]) <= int(time.time()) or claims["role"] not in ROLES:
            raise ValueError("expired or invalid role")
        return Principal(
            user_id=claims["sub"], organization_id=claims["org"], role=claims["role"], email=claims["email"]
        )
    except (KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(401, "Invalid or expired bearer token") from exc


def current_user(
    db: Db,
    authorization: Annotated[str, Header()] = "",
) -> Principal:
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Bearer authentication is required")
    principal = decode_token(token)
    user = db.get(User, principal.user_id)
    if not user or not user.active or user.organization_id != principal.organization_id or user.role != principal.role:
        raise HTTPException(401, "Account is inactive or token has been revoked")
    return principal


CurrentUser = Annotated[Principal, Depends(current_user)]


def require_roles(*roles: str):
    def check(user: CurrentUser) -> Principal:
        if user.role not in roles:
            raise HTTPException(403, "Your role cannot perform this action")
        return user

    return check


def require_write_access(x_caimex_token: Annotated[str, Header(default="")] = "") -> None:
    """Compatibility dependency. New routes must use current_user and roles."""
    token = os.getenv("CAIMEX_DEMO_TOKEN")
    if not token:
        raise HTTPException(503, "Legacy demo writes are disabled")
    if not secrets.compare_digest(token.encode(), x_caimex_token.encode()):
        raise HTTPException(401, "A valid CAIMEX demo token is required")


@router.post("/bootstrap", status_code=201)
def bootstrap(body: BootstrapInput, db: Db) -> dict:
    configured = os.getenv("CAIMEX_BOOTSTRAP_TOKEN", "")
    if len(configured) < 32 or not secrets.compare_digest(configured.encode(), body.bootstrap_token.encode()):
        raise HTTPException(401, "A valid one-time bootstrap token is required")
    insert = pg_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    claimed = db.execute(insert(BootstrapClaim).values(id=1).on_conflict_do_nothing().returning(BootstrapClaim.id))
    if claimed.scalar_one_or_none() is None:
        raise HTTPException(409, "Initial administrator has already been created")
    if db.scalar(select(User.id).limit(1)):
        raise HTTPException(409, "Initial administrator has already been created")
    org = db.get(Organization, "demo") or Organization(id=str(uuid4()), name=body.organization.strip())
    org.name = body.organization.strip()
    user = User(
        id=str(uuid4()),
        organization_id=org.id,
        email=str(body.email).lower(),
        password_hash=_password_hash(body.password),
        role="org_admin",
        active=True,
    )
    db.add_all([org, user])
    db.commit()
    return {
        "access_token": issue_token(user),
        "token_type": "bearer",
        "expires_in": 28800,
        "organization_id": org.id,
        "role": user.role,
    }


@router.post("/organizations", status_code=201)
def provision_organization(
    body: OrganizationProvisionInput,
    db: Db,
    provisioning_token: Annotated[str, Header(alias="x-caimex-org-provisioning-token")] = "",
) -> dict:
    configured = os.getenv("CAIMEX_ORG_PROVISIONING_TOKEN", "")
    if len(configured) < 32 or not secrets.compare_digest(configured.encode(), provisioning_token.encode()):
        raise HTTPException(401, "A valid organisation provisioning token is required")
    email = str(body.email).lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    organization = Organization(id=str(uuid4()), name=body.organization.strip())
    user = User(
        id=str(uuid4()),
        organization_id=organization.id,
        email=email,
        password_hash=_password_hash(body.password),
        role="org_admin",
        active=True,
    )
    db.add_all([organization, user])
    db.commit()
    return {
        "access_token": issue_token(user),
        "token_type": "bearer",
        "expires_in": 28800,
        "organization_id": organization.id,
        "role": user.role,
    }


def _login_key(client_ip: str, email: str) -> str:
    return hmac.new(_signing_secret(), f"{client_ip}\0{email}".encode(), hashlib.sha256).hexdigest()


def _check_login_allowed(db: Session, key: str, now: int) -> None:
    throttle = db.get(LoginThrottle, key)
    if throttle and now - throttle.window_started < _LOGIN_WINDOW_SECONDS and throttle.failures >= _LOGIN_MAX_FAILURES:
        raise HTTPException(429, "Too many failed sign-in attempts. Try again in 15 minutes.")


def _record_login_failure(db: Session, key: str, now: int) -> None:
    db.execute(delete(LoginThrottle).where(LoginThrottle.last_attempt < now - 24 * 60 * 60))
    dialect_insert = pg_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    table = LoginThrottle.__table__
    expired = table.c.window_started <= now - _LOGIN_WINDOW_SECONDS
    statement = (
        dialect_insert(LoginThrottle)
        .values(
            key=key,
            window_started=now,
            failures=1,
            last_attempt=now,
        )
        .on_conflict_do_update(
            index_elements=[table.c.key],
            set_={
                "window_started": case((expired, now), else_=table.c.window_started),
                "failures": case((expired, 1), else_=table.c.failures + 1),
                "last_attempt": now,
            },
        )
    )
    db.execute(statement)
    db.commit()


def _record_login_success(db: Session, key: str, now: int) -> None:
    db.execute(delete(LoginThrottle).where(LoginThrottle.key == key))
    db.execute(delete(LoginThrottle).where(LoginThrottle.last_attempt < now - 24 * 60 * 60))
    db.commit()


@router.post("/login")
def login(body: LoginInput, request: Request, db: Db) -> dict:
    now = int(time.time())
    key = _login_key(request.client.host if request.client else "unknown", str(body.email).lower())
    _check_login_allowed(db, key, now)
    user = db.scalar(select(User).where(User.email == str(body.email).lower(), User.active.is_(True)))
    password_ok = _verify_password(body.password, user.password_hash if user else _dummy_password_hash)
    if not user or not password_ok:
        _record_login_failure(db, key, now)
        raise HTTPException(401, "Email or password is incorrect")
    _record_login_success(db, key, now)
    return {
        "access_token": issue_token(user),
        "token_type": "bearer",
        "expires_in": 28800,
        "organization_id": user.organization_id,
        "role": user.role,
    }


@router.post("/users", status_code=201)
def create_user(body: UserCreateInput, user: Annotated[Principal, Depends(require_roles("org_admin"))], db: Db) -> dict:
    email = str(body.email).lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    created = User(
        id=str(uuid4()),
        organization_id=user.organization_id,
        email=email,
        password_hash=_password_hash(body.password),
        role=body.role,
        active=True,
    )
    db.add(created)
    db.commit()
    return {
        "id": created.id,
        "organization_id": created.organization_id,
        "email": created.email,
        "role": created.role,
        "active": created.active,
    }


@router.get("/users")
def list_users(user: Annotated[Principal, Depends(require_roles("org_admin"))], db: Db) -> dict:
    users = db.scalars(select(User).where(User.organization_id == user.organization_id).order_by(User.email))
    return {"items": [{"id": row.id, "email": row.email, "role": row.role, "active": row.active} for row in users]}


@router.get("/me")
def me(user: CurrentUser) -> dict:
    return user.model_dump()


ai_context_router = APIRouter(prefix="/api/v1", tags=["AI context"])


@ai_context_router.get("/ai-context")
def ai_context(user: CurrentUser, db: Db) -> dict:
    rows = list(
        db.scalars(
            select(Usage)
            .where(Usage.organization_id == user.organization_id)
            .order_by(Usage.date.desc(), Usage.id)
            .limit(10_000)
        )
    )
    return {
        "summary": totals(rows),
        "usage": [{key: value for key, value in row.__dict__.items() if not key.startswith("_")} for row in rows],
        "catalog": {key: value for key, value in load_fixture().items() if key != "usage"},
        "synthetic": bool(rows) and all(row.synthetic for row in rows),
        "currency": "USD",
    }
