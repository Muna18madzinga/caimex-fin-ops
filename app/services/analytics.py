from datetime import UTC, datetime

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import UsageRecord


def _date_filtered(query, from_date=None, to_date=None):
    if from_date is not None:
        query = query.filter(UsageRecord.occurred_at >= from_date)
    if to_date is not None:
        query = query.filter(UsageRecord.occurred_at <= to_date)
    return query


def summary(db: Session, from_date=None, to_date=None) -> dict:
    query = _date_filtered(
        db.query(
            func.coalesce(func.sum(UsageRecord.cost_usd), 0.0),
            func.coalesce(func.sum(UsageRecord.requests), 0),
            func.coalesce(func.sum(UsageRecord.tasks_completed), 0),
            func.coalesce(
                func.sum(UsageRecord.input_tokens + UsageRecord.output_tokens + UsageRecord.reasoning_tokens), 0
            ),
        ),
        from_date,
        to_date,
    )
    spend, requests, tasks, tokens = query.one()
    return {
        "total_spend_usd": round(float(spend), 2),
        "requests": int(requests),
        "tasks_completed": int(tasks),
        "tokens": int(tokens),
        "cost_per_task_usd": round(float(spend) / tasks, 6) if tasks else 0,
    }


def spend_by_model(db: Session, from_date=None, to_date=None) -> list[dict]:
    query = db.query(
        UsageRecord.model,
        func.sum(UsageRecord.cost_usd).label("cost"),
        func.sum(UsageRecord.requests).label("requests"),
    )
    rows = (
        _date_filtered(query, from_date, to_date)
        .group_by(UsageRecord.model)
        .order_by(func.sum(UsageRecord.cost_usd).desc())
        .all()
    )
    return [{"model": r.model, "cost_usd": round(float(r.cost), 2), "requests": int(r.requests)} for r in rows]


def spend_by_agent(db: Session, from_date=None, to_date=None) -> list[dict]:
    query = db.query(
        UsageRecord.agent_name,
        func.sum(UsageRecord.cost_usd).label("cost"),
        func.sum(UsageRecord.tasks_completed).label("tasks"),
    )
    rows = (
        _date_filtered(query, from_date, to_date)
        .group_by(UsageRecord.agent_name)
        .order_by(func.sum(UsageRecord.cost_usd).desc())
        .all()
    )
    return [{"agent": r.agent_name, "cost_usd": round(float(r.cost), 2), "tasks": int(r.tasks)} for r in rows]


def forecast_monthly(db: Session) -> dict:
    now = datetime.now(UTC)
    start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    spend = (
        db.query(func.coalesce(func.sum(UsageRecord.cost_usd), 0.0)).filter(UsageRecord.occurred_at >= start).scalar()
        or 0
    )
    elapsed_days = max((now - start).total_seconds() / 86400, 1 / 24)
    next_month = (
        start.replace(year=start.year + 1, month=1) if start.month == 12 else start.replace(month=start.month + 1)
    )
    days = (next_month - start).days
    projected = float(spend) / elapsed_days * days
    return {
        "month_to_date_usd": round(float(spend), 2),
        "projected_month_end_usd": round(projected, 2),
        "days_elapsed": round(elapsed_days, 1),
        "days_in_month": days,
    }
