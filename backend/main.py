from contextlib import asynccontextmanager
from datetime import date
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .analytics import forecast, period_rows, roi, totals
from .auth import CurrentUser, Principal, ai_context_router, require_roles
from .auth import router as auth_router
from .database import get_db
from .ingestion import router as ingestion_router
from .investigation import investigate
from .migrate import is_ready, migrate
from .models import Investigation, Usage
from .seed import load_fixture, seed


@asynccontextmanager
async def lifespan(_app: FastAPI):
    import os

    if os.getenv("CAIMEX_AUTO_INIT", "1") == "1":
        migrate()
    if os.getenv("CAIMEX_SEED_DEMO", "0") == "1":
        seed()
    yield


app = FastAPI(
    title="CAIMEX AI FinOps API",
    version="1.0.0",
    summary="Usage ledger, cost analytics, forecasting and governed optimisation for enterprise AI spend.",
    description=(
        "System of record for CAIMEX. Every endpoint except health checks and sign-in is scoped to the "
        "caller's organisation via a signed bearer token. Sandbox execution never changes live provider settings."
    ),
    license_info={"name": "MIT", "url": "https://opensource.org/licenses/MIT"},
    lifespan=lifespan,
)
API = "/api/v1"
Db = Annotated[Session, Depends(get_db)]
app.include_router(ingestion_router)
app.include_router(auth_router)
app.include_router(ai_context_router)


def read_rows(db: Session, organization_id: str) -> list[Usage]:
    return list(
        db.scalars(select(Usage).where(Usage.organization_id == organization_id).order_by(Usage.date, Usage.id))
    )


def serialize(row: Usage) -> dict:
    attributes = dict(row.__dict__)
    attributes.pop("_sa_instance_state", None)
    attributes.update(totals([row]))
    return attributes


@app.get(API + "/health", tags=["system"])
def health() -> dict:
    return {"ok": True, "service": "caimex-data"}


@app.get(API + "/ready", tags=["system"])
def ready() -> dict:
    if not is_ready():
        raise HTTPException(503, "Database schema is unavailable")
    return {"ok": True}


@app.get(API + "/bootstrap", tags=["analytics"])
def bootstrap(db: Db, user: CurrentUser) -> dict:
    rows = read_rows(db, user.organization_id)
    return {"usage": [serialize(row) for row in rows], "synthetic": bool(rows) and all(row.synthetic for row in rows)}


@app.get(API + "/summary", tags=["analytics"])
def summary(
    db: Db, user: CurrentUser, period: Literal["this-month", "last-3-months", "ytd", "last-12-months"] = "this-month"
) -> dict:
    current, previous = period_rows(read_rows(db, user.organization_id), period)
    return {
        "totals": totals(current),
        "previous": totals(previous) if previous is not None else None,
        "activeWorkloads": len({row.workloadId for row in current}),
    }


@app.get(API + "/usage", tags=["usage"])
def usage(
    db: Db,
    user: CurrentUser,
    dateFrom: date | None = None,
    dateTo: date | None = None,
    provider: str | None = None,
    model: str | None = None,
    department: str | None = None,
    workload: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(100, ge=1, le=500),
) -> dict:
    if dateFrom and dateTo and dateFrom > dateTo:
        raise HTTPException(422, "dateFrom must be on or before dateTo")
    filters = [Usage.organization_id == user.organization_id]
    if dateFrom:
        filters.append(Usage.date >= dateFrom.isoformat())
    if dateTo:
        filters.append(Usage.date <= dateTo.isoformat())
    for value, column in (
        (provider, Usage.provider),
        (model, Usage.model),
        (department, Usage.department),
        (workload, Usage.workloadId),
    ):
        if value:
            filters.append(column == value)
    total = db.scalar(select(func.count()).select_from(Usage).where(*filters))
    results = db.scalars(
        select(Usage).where(*filters).order_by(Usage.date.desc(), Usage.id).offset((page - 1) * limit).limit(limit)
    )
    return {"items": [serialize(row) for row in results], "total": total, "page": page, "limit": limit}


@app.get(API + "/forecast", tags=["analytics"])
def forecast_route(
    db: Db, user: CurrentUser, horizon: int = Query(4, ge=1, le=12), adoption: float = Query(0, ge=-0.95, le=1)
) -> dict:
    return forecast(read_rows(db, user.organization_id), horizon, adoption)


@app.get(API + "/roi", tags=["analytics"])
def roi_route(
    db: Db, user: CurrentUser, period: Literal["this-month", "last-3-months", "ytd", "last-12-months"] = "this-month"
) -> dict:
    current, _ = period_rows(read_rows(db, user.organization_id), period)
    return roi(current, load_fixture())


@app.get(API + "/catalog", tags=["analytics"])
def catalog(_user: CurrentUser) -> dict:
    reference = {key: val for key, val in load_fixture().items() if key not in {"usage", "replays"}}
    return {**reference, "rateUsage": "Illustrative demo pricing in USD"}


class InvestigationRequest(BaseModel):
    month: str = Field(pattern=r"^[0-9]{4}-(0[1-9]|1[0-2])$")
    prompt: str = Field(min_length=1, max_length=2000)

    @field_validator("month")
    @classmethod
    def valid_month(cls, value: str) -> str:
        date.fromisoformat(value + "-01")
        return value

    @field_validator("prompt")
    @classmethod
    def nonblank_prompt(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("prompt must not be blank")
        return cleaned


def record(row: Investigation) -> dict:
    return {"id": row.id, "month": row.month, "prompt": row.prompt, "createdAt": row.created_at, "report": row.report}


@app.get(API + "/investigations", tags=["investigations"])
def investigations(db: Db, user: CurrentUser, limit: int = Query(50, ge=1, le=200)) -> dict:
    rows = db.scalars(
        select(Investigation)
        .where(Investigation.organization_id == user.organization_id)
        .order_by(Investigation.created_at.desc())
        .limit(limit)
    )
    return {"items": [record(row) for row in rows]}


@app.post(API + "/investigations", status_code=201, tags=["investigations"])
def create_investigation(
    body: InvestigationRequest,
    db: Db,
    user: Annotated[Principal, Depends(require_roles("org_admin", "finops_manager", "financial_analyst"))],
) -> dict:
    rows = read_rows(db, user.organization_id)
    if not any(row.month == body.month for row in rows):
        raise HTTPException(404, "No usage records for the requested month")
    event = investigate(rows, body.month, body.prompt)
    event.organization_id = user.organization_id
    db.add(event)
    db.commit()
    return record(event)


try:
    from .governance import router as governance_router
except ModuleNotFoundError as exc:
    if exc.name != "backend.governance":
        raise
else:
    app.include_router(governance_router)
