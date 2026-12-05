from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import UsageRecord


def investigate_costs(db: Session) -> dict:
    rows = (
        db.query(
            UsageRecord.agent_name,
            UsageRecord.model,
            func.sum(UsageRecord.cost_usd).label("spend"),
            func.sum(UsageRecord.requests).label("requests"),
            func.sum(UsageRecord.input_tokens + UsageRecord.output_tokens).label("tokens"),
        )
        .group_by(UsageRecord.agent_name, UsageRecord.model)
        .order_by(func.sum(UsageRecord.cost_usd).desc())
        .all()
    )
    total = sum(float(r.spend or 0) for r in rows)
    drivers = [
        {
            "agent": r.agent_name,
            "model": r.model,
            "spend_usd": round(float(r.spend or 0), 2),
            "requests": int(r.requests or 0),
            "tokens": int(r.tokens or 0),
            "share_of_spend_pct": round(float(r.spend or 0) / total * 100, 1) if total else 0,
        }
        for r in rows
    ]
    return {
        "total_spend_usd": round(total, 2),
        "largest_cost_drivers": drivers[:10],
        "finding_count": len(drivers),
        "method": "aggregated usage records",
    }
