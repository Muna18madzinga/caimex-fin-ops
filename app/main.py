from contextlib import asynccontextmanager
from datetime import UTC, datetime
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.agents.orchestrator import run_cost_investigation
from app.config import settings
from app.core.security import require_api_key
from app.database import Base, engine, get_db
from app.models import AuditEvent, ModelRate, OptimisationProposal, UsageRecord
from app.schemas import ApprovalIn, ProposalOut, UsageIn, UsageOut
from app.services.analytics import (
    forecast_monthly,
    spend_by_agent,
    spend_by_model,
    summary,
)
from app.services.costing import price_usage


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description=(
        "Enterprise AI FinOps backend for token-level cost accounting, usage analytics, "
        "forecasting, cost investigation and human-governed optimisation."
    ),
    lifespan=lifespan,
    openapi_tags=[
        {"name": "System", "description": "Service health and runtime information."},
        {"name": "Executive analytics", "description": "Spend, productivity and forecasting endpoints."},
        {"name": "Usage ledger", "description": "Ingest and query priced AI usage events."},
        {"name": "Model governance", "description": "Rate cards and optimisation approval workflow."},
        {"name": "Audit", "description": "Immutable-style activity history for governed actions."},
    ],
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-API-Key", "X-Request-ID"],
)


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or str(uuid4())
    request.state.request_id = request_id
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    return response


@app.exception_handler(Exception)
async def unexpected_error_handler(request: Request, exc: Exception):
    # Detailed exception text is intentionally not returned to API clients.
    return JSONResponse(
        status_code=500,
        content={
            "detail": "An unexpected server error occurred",
            "request_id": getattr(request.state, "request_id", None),
        },
    )


@app.get("/health", tags=["System"])
def health():
    return {"status": "ok", "service": settings.app_name, "version": "1.0.0", "environment": settings.environment}


@app.get("/ready", tags=["System"])
def readiness(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ready", "database": "connected"}
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Database unavailable") from exc


@app.get(f"{settings.api_prefix}/dashboard", tags=["Executive analytics"], dependencies=[Depends(require_api_key)])
def dashboard(
    from_date: datetime | None = Query(default=None, alias="from"),
    to_date: datetime | None = Query(default=None, alias="to"),
    db: Session = Depends(get_db),
):
    if from_date and to_date and from_date > to_date:
        raise HTTPException(status_code=422, detail="'from' must be earlier than 'to'")
    return {
        "summary": summary(db, from_date=from_date, to_date=to_date),
        "forecast": forecast_monthly(db),
        "spend_by_model": spend_by_model(db, from_date=from_date, to_date=to_date),
        "spend_by_agent": spend_by_agent(db, from_date=from_date, to_date=to_date),
    }


@app.post(
    f"{settings.api_prefix}/usage",
    response_model=UsageOut,
    status_code=201,
    tags=["Usage ledger"],
    dependencies=[Depends(require_api_key)],
)
def ingest_usage(payload: UsageIn, db: Session = Depends(get_db)):
    data = payload.model_dump()
    data["occurred_at"] = data["occurred_at"] or datetime.now(UTC)
    try:
        data["cost_usd"] = price_usage(db, data)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    record = UsageRecord(**data)
    db.add(record)
    db.flush()
    db.add(
        AuditEvent(
            actor="system:usage-api",
            action="usage.ingested",
            entity_type="usage_record",
            entity_id=str(record.id),
            detail={"model": record.model, "cost_usd": record.cost_usd},
        )
    )
    db.commit()
    db.refresh(record)
    return record


@app.get(f"{settings.api_prefix}/usage", tags=["Usage ledger"], dependencies=[Depends(require_api_key)])
def list_usage(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    department: str | None = None,
    agent: str | None = None,
    model: str | None = None,
    from_date: datetime | None = Query(default=None, alias="from"),
    to_date: datetime | None = Query(default=None, alias="to"),
    db: Session = Depends(get_db),
):
    query = db.query(UsageRecord)
    if department:
        query = query.filter(UsageRecord.department == department)
    if agent:
        query = query.filter(UsageRecord.agent_name == agent)
    if model:
        query = query.filter(UsageRecord.model == model)
    if from_date:
        query = query.filter(UsageRecord.occurred_at >= from_date)
    if to_date:
        query = query.filter(UsageRecord.occurred_at <= to_date)
    total = query.count()
    rows = query.order_by(UsageRecord.occurred_at.desc()).offset(offset).limit(limit).all()
    return {
        "items": [
            {
                "id": r.id,
                "occurred_at": r.occurred_at,
                "department": r.department,
                "project": r.project,
                "agent_name": r.agent_name,
                "provider": r.provider,
                "model": r.model,
                "input_tokens": r.input_tokens,
                "cached_input_tokens": r.cached_input_tokens,
                "output_tokens": r.output_tokens,
                "reasoning_tokens": r.reasoning_tokens,
                "total_tokens": r.input_tokens + r.output_tokens + r.reasoning_tokens,
                "requests": r.requests,
                "tasks_completed": r.tasks_completed,
                "latency_ms": r.latency_ms,
                "quality_score": r.quality_score,
                "cost_usd": r.cost_usd,
            }
            for r in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@app.get(f"{settings.api_prefix}/rates", tags=["Model governance"], dependencies=[Depends(require_api_key)])
def list_rates(db: Session = Depends(get_db)):
    rows = db.query(ModelRate).filter_by(active=True).order_by(ModelRate.provider, ModelRate.model).all()
    return [
        {
            "provider": r.provider,
            "model": r.model,
            "input_per_1m": r.input_per_1m,
            "cached_input_per_1m": r.cached_input_per_1m,
            "output_per_1m": r.output_per_1m,
            "reasoning_per_1m": r.reasoning_per_1m,
            "quality_score": r.quality_score,
            "p50_latency_ms": r.p50_latency_ms,
        }
        for r in rows
    ]


@app.post(
    f"{settings.api_prefix}/investigations/run", tags=["Model governance"], dependencies=[Depends(require_api_key)]
)
def investigate(db: Session = Depends(get_db)):
    result = run_cost_investigation(db)
    db.add(
        AuditEvent(
            actor="system:orchestrator",
            action="investigation.completed",
            entity_type="investigation",
            entity_id="latest",
            detail={"steps": result["steps"], "proposals_created": result["proposals_created"]},
        )
    )
    db.commit()
    return result


@app.get(
    f"{settings.api_prefix}/optimisations",
    response_model=list[ProposalOut],
    tags=["Model governance"],
    dependencies=[Depends(require_api_key)],
)
def proposals(status: str | None = None, db: Session = Depends(get_db)):
    query = db.query(OptimisationProposal)
    if status:
        query = query.filter(OptimisationProposal.status == status)
    return query.order_by(OptimisationProposal.created_at.desc()).all()


@app.post(
    f"{settings.api_prefix}/optimisations/{{proposal_id}}/approve",
    tags=["Model governance"],
    dependencies=[Depends(require_api_key)],
)
def approve(proposal_id: int, payload: ApprovalIn, db: Session = Depends(get_db)):
    proposal = db.get(OptimisationProposal, proposal_id)
    if not proposal:
        raise HTTPException(status_code=404, detail="Proposal not found")
    if proposal.status != "awaiting_approval":
        raise HTTPException(status_code=409, detail=f"Proposal is {proposal.status}")
    proposal.status = "approved"
    proposal.approved_by = payload.approved_by
    db.add(
        AuditEvent(
            actor=payload.approved_by,
            action="optimisation.approved",
            entity_type="optimisation_proposal",
            entity_id=str(proposal.id),
            detail={"from_model": proposal.current_model, "to_model": proposal.recommended_model},
        )
    )
    db.commit()
    return {
        "id": proposal.id,
        "status": proposal.status,
        "approved_by": proposal.approved_by,
        "message": "Approved for sandbox execution only; production routing was not changed.",
    }


@app.post(
    f"{settings.api_prefix}/optimisations/{{proposal_id}}/execute-sandbox",
    tags=["Model governance"],
    dependencies=[Depends(require_api_key)],
)
def execute_sandbox(proposal_id: int, db: Session = Depends(get_db)):
    proposal = db.get(OptimisationProposal, proposal_id)
    if not proposal:
        raise HTTPException(status_code=404, detail="Proposal not found")
    if proposal.status != "approved":
        raise HTTPException(status_code=409, detail="Human approval is required before execution")
    proposal.status = "executed_sandbox"
    proposal.executed_at = datetime.now(UTC)
    db.add(
        AuditEvent(
            actor="system:sandbox",
            action="optimisation.executed_sandbox",
            entity_type="optimisation_proposal",
            entity_id=str(proposal.id),
            detail={
                "recommended_model": proposal.recommended_model,
                "estimated_monthly_saving": proposal.expected_monthly_saving,
            },
        )
    )
    db.commit()
    return {
        "id": proposal.id,
        "status": proposal.status,
        "message": "Sandbox state updated. Production model routing was not changed.",
    }


@app.get(f"{settings.api_prefix}/audit", tags=["Audit"], dependencies=[Depends(require_api_key)])
def audit(
    limit: int = Query(default=100, ge=1, le=500), offset: int = Query(default=0, ge=0), db: Session = Depends(get_db)
):
    query = db.query(AuditEvent)
    total = query.count()
    rows = query.order_by(AuditEvent.occurred_at.desc()).offset(offset).limit(limit).all()
    return {
        "items": [
            {
                "id": r.id,
                "occurred_at": r.occurred_at,
                "actor": r.actor,
                "action": r.action,
                "entity_type": r.entity_type,
                "entity_id": r.entity_id,
                "detail": r.detail,
            }
            for r in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }
