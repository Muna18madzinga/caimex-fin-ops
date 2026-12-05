from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import ModelRate, OptimisationProposal, UsageRecord


def generate_proposals(db: Session, quality_floor: float = 95.0) -> list[OptimisationProposal]:
    groups = (
        db.query(
            UsageRecord.agent_name,
            UsageRecord.model,
            func.sum(UsageRecord.cost_usd).label("spend"),
            func.sum(UsageRecord.requests).label("requests"),
        )
        .group_by(UsageRecord.agent_name, UsageRecord.model)
        .all()
    )
    created = []
    for group in groups:
        current = db.query(ModelRate).filter_by(model=group.model, active=True).first()
        if not current or current.quality_score < quality_floor or not group.requests:
            continue
        candidates = (
            db.query(ModelRate)
            .filter(
                ModelRate.active.is_(True),
                ModelRate.model != current.model,
                ModelRate.quality_score >= quality_floor,
                ModelRate.p50_latency_ms <= max(current.p50_latency_ms * 1.5, 1),
            )
            .all()
        )
        candidates = [
            c
            for c in candidates
            if c.input_per_1m + c.output_per_1m + c.reasoning_per_1m
            < current.input_per_1m + current.output_per_1m + current.reasoning_per_1m
        ]
        if not candidates:
            continue
        candidate = min(candidates, key=lambda c: c.input_per_1m + c.output_per_1m + c.reasoning_per_1m)
        current_monthly = float(group.spend) * 30
        old_rate = current.input_per_1m + current.output_per_1m + current.reasoning_per_1m
        new_rate = candidate.input_per_1m + candidate.output_per_1m + candidate.reasoning_per_1m
        projected = current_monthly * (new_rate / old_rate) if old_rate else current_monthly
        saving = max(current_monthly - projected, 0)
        if saving <= 0:
            continue
        proposal = OptimisationProposal(
            agent_name=group.agent_name,
            current_model=current.model,
            recommended_model=candidate.model,
            monthly_current_cost=round(current_monthly, 2),
            monthly_projected_cost=round(projected, 2),
            expected_monthly_saving=round(saving, 2),
            quality_floor=quality_floor,
            recommended_quality=candidate.quality_score,
            rationale=f"{candidate.model} meets the {quality_floor:.1f}% quality floor and has a lower indicative rate profile. Replay representative workload before production routing.",
        )
        db.add(proposal)
        created.append(proposal)
    db.commit()
    for proposal in created:
        db.refresh(proposal)
    return created
