"""Persistent, policy gated sandbox decisions for the CAIMEX demonstration."""

from datetime import UTC, datetime
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import JSON, DateTime, ForeignKey, Numeric, String, Text, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Mapped, Session, mapped_column

from .auth import CurrentUser, Principal, require_roles
from .database import Base, get_db
from .pricing import replay as calculate_replay
from .seed import load_fixture


class ProposalDecision(Base):
    __tablename__ = "proposal_decisions"

    proposal_id: Mapped[str] = mapped_column(String(80), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    approved_by: Mapped[str | None] = mapped_column(String(120))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    comment: Mapped[str | None] = mapped_column(Text)
    executed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    replay: Mapped[dict | None] = mapped_column(JSON)


class GovernanceEvent(Base):
    __tablename__ = "governance_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    proposal_id: Mapped[str | None] = mapped_column(String(80), ForeignKey("proposal_decisions.proposal_id"))
    organization_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    kind: Mapped[str] = mapped_column(String(24), nullable=False)
    actor: Mapped[str] = mapped_column(String(120), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    detail: Mapped[str] = mapped_column(Text, nullable=False)


class BudgetOverride(Base):
    __tablename__ = "budget_overrides"

    key: Mapped[str] = mapped_column(String(150), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    value: Mapped[float] = mapped_column(Numeric(18, 2), nullable=False)


class DecisionInput(BaseModel):
    comment: str = Field(default="", max_length=2000)


class BudgetInput(BaseModel):
    value: float = Field(ge=0, le=1_000_000_000, allow_inf_nan=False)


router = APIRouter(prefix="/api/v1/governance", tags=["governance"])
Db = Annotated[Session, Depends(get_db)]
Approver = Annotated[Principal, Depends(require_roles("org_admin", "finops_manager"))]
BudgetEditor = Annotated[Principal, Depends(require_roles("org_admin", "finops_manager"))]


def _decision_key(organization_id: str, proposal_id: str) -> str:
    return f"{organization_id}:{proposal_id}"


def _proposal_ids() -> set[str]:
    proposals = load_fixture()["proposals"]
    return {proposal["id"] for proposal in proposals}


def _state(db: Session, organization_id: str) -> dict:
    decisions = db.scalars(select(ProposalDecision).where(ProposalDecision.organization_id == organization_id)).all()
    events = db.scalars(
        select(GovernanceEvent)
        .where(GovernanceEvent.organization_id == organization_id)
        .order_by(GovernanceEvent.at.desc())
    ).all()
    budgets = db.scalars(select(BudgetOverride).where(BudgetOverride.organization_id == organization_id)).all()
    return {
        "opp": {
            item.proposal_id.split(":", 1)[-1]: {
                "status": item.status,
                "approvedBy": item.approved_by,
                "decidedAt": item.decided_at.isoformat() if item.decided_at else None,
                "comment": item.comment,
                "executedAt": item.executed_at.isoformat() if item.executed_at else None,
                "verifiedAt": item.verified_at.isoformat() if item.verified_at else None,
                "replay": item.replay,
            }
            for item in decisions
        },
        "events": [
            {
                "id": event.id,
                "at": event.at.isoformat(),
                "kind": event.kind,
                "actor": event.actor,
                "title": event.title,
                "detail": event.detail,
            }
            for event in events
        ],
        "budgetOverrides": {":".join(item.key.split(":")[1:]): float(item.value) for item in budgets},
    }


@router.get("/state")
def get_state(db: Db, user: CurrentUser) -> dict:
    return _state(db, user.organization_id)


@router.post("/proposals/{proposal_id}/{action}")
def decide(
    proposal_id: str,
    action: Literal["approve", "reject", "execute", "verify"],
    body: DecisionInput,
    db: Db,
    user: Approver,
) -> dict:
    if proposal_id not in _proposal_ids():
        raise HTTPException(404, "Unknown proposal")

    expected = {"approve": "proposed", "reject": "proposed", "execute": "approved", "verify": "executed"}
    next_status = {"approve": "approved", "reject": "rejected", "execute": "executed", "verify": "verified"}
    proposal = next(item for item in load_fixture()["proposals"] if item["id"] == proposal_id)
    if action == "execute" and (proposal.get("qualityDelta") is None or proposal.get("risk") == "high"):
        raise HTTPException(422, "Proposal requires a documented quality evaluation before sandbox execution")
    dialect_insert = pg_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    db.execute(
        dialect_insert(ProposalDecision)
        .values(
            proposal_id=_decision_key(user.organization_id, proposal_id),
            organization_id=user.organization_id,
            status="proposed",
        )
        .on_conflict_do_nothing(index_elements=[ProposalDecision.proposal_id])
    )
    decision_id = _decision_key(user.organization_id, proposal_id)
    existing = db.get(ProposalDecision, decision_id)
    if action == "execute" and existing and existing.approved_by == user.email:
        db.rollback()
        raise HTTPException(403, "A different FinOps approver must execute the approved proposal")
    at = datetime.now(UTC)
    actor = user.email
    changes = {"status": next_status[action]}
    if action in ("approve", "reject"):
        changes.update(approved_by=actor, decided_at=at, comment=body.comment)
    elif action == "execute":
        changes["executed_at"] = at
    else:
        changes["verified_at"] = at
        calculated = calculate_replay(db, proposal)
        if calculated is None:
            db.rollback()
            raise HTTPException(422, "No usage evidence is available for sandbox verification")
        changes["replay"] = calculated
    result = db.execute(
        update(ProposalDecision)
        .where(
            ProposalDecision.proposal_id == decision_id,
            ProposalDecision.organization_id == user.organization_id,
            ProposalDecision.status == expected[action],
        )
        .values(**changes)
    )
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "Proposal changed state before this action completed")
    db.add(
        GovernanceEvent(
            id=str(uuid4()),
            proposal_id=decision_id,
            organization_id=user.organization_id,
            at=at,
            kind={"approve": "approval", "reject": "rejection", "execute": "execution", "verify": "verification"}[
                action
            ],
            actor=actor,
            title=f"{action.capitalize()} {proposal_id}",
            detail=(
                "Sandbox only. No provider configuration changed."
                if action == "execute"
                else "Simulated replay calculated from persisted usage records."
                if action == "verify"
                else body.comment
            ),
        )
    )
    db.commit()
    return _state(db, user.organization_id)


@router.put("/budgets/{department}/{month}")
def set_budget(department: str, month: str, body: BudgetInput, db: Db, user: BudgetEditor) -> dict:
    if (
        len(month) != 7
        or month[4] != "-"
        or not month[:4].isascii()
        or not month[:4].isdigit()
        or not month[5:].isascii()
        or not month[5:].isdigit()
        or int(month[5:]) not in range(1, 13)
    ):
        raise HTTPException(422, "Invalid month")
    departments = {workload["department"] for workload in load_fixture()["workloads"]}
    if department not in departments:
        raise HTTPException(404, "Unknown department")
    key = f"{user.organization_id}:{department}:{month}"
    dialect_insert = pg_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    db.execute(
        dialect_insert(BudgetOverride)
        .values(key=key, organization_id=user.organization_id, value=body.value)
        .on_conflict_do_update(index_elements=[BudgetOverride.key], set_={"value": body.value})
    )
    db.add(
        GovernanceEvent(
            id=str(uuid4()),
            organization_id=user.organization_id,
            at=datetime.now(UTC),
            kind="budget",
            actor=user.email,
            title="Budget updated",
            detail=f"{department}:{month} set to USD {body.value:,.2f}",
        )
    )
    db.commit()
    return _state(db, user.organization_id)
