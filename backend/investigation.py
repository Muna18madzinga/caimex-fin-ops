from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from statistics import fmean, pstdev
from uuid import uuid4

from .analytics import forecast, month_shift, totals
from .models import Investigation, Usage
from .seed import load_fixture


def cost_by(rows: list[Usage], field: str) -> dict:
    groups = defaultdict(list)
    for row in rows:
        groups[getattr(row, field)].append(row)
    return {key: totals(values)["cost"] for key, values in groups.items()}


def investigate(rows: list[Usage], month: str, prompt: str) -> Investigation:
    prev_month = month_shift(month, -1)
    current = [row for row in rows if row.month == month]
    previous = [row for row in rows if row.month == prev_month]
    total, prior_total = totals(current)["cost"], totals(previous)["cost"]
    old, new = cost_by(previous, "workloadId"), cost_by(current, "workloadId")
    drivers = [
        {
            "workloadId": key,
            "cost": new.get(key, 0),
            "priorCost": old.get(key, 0),
            "delta": new.get(key, 0) - old.get(key, 0),
        }
        for key in sorted(old.keys() | new.keys())
    ]
    drivers.sort(key=lambda driver: driver["delta"], reverse=True)
    daily = cost_by(rows, "date")
    start = date.fromisoformat(month + "-01")
    baseline_from = (start - timedelta(days=28)).isoformat()
    anomalies = []
    for day, cost in sorted(cost_by(current, "date").items()):
        is_weekend = date.fromisoformat(day).weekday() >= 5
        values = [
            amount
            for day_key, amount in daily.items()
            if baseline_from <= day_key < start.isoformat()
            and (date.fromisoformat(day_key).weekday() >= 5) == is_weekend
        ]
        if not values:
            continue
        average = fmean(values)
        upper = average + 3 * max(pstdev(values), average * 0.03)
        if cost > upper:
            anomalies.append({"date": day, "cost": cost, "expected": average, "upper": upper})
    proposals = [
        proposal
        for proposal in load_fixture()["proposals"]
        if proposal["detectedOn"].startswith(month) and any(workload in new for workload in proposal["workloadIds"])
    ]
    report = {
        "method": "Deterministic comparison using persisted usage",
        "month": month,
        "prevMonth": prev_month,
        "total": total,
        "prevTotal": prior_total,
        "change": total - prior_total,
        "changePct": (total - prior_total) / prior_total if prior_total else None,
        "contributions": drivers,
        "anomalies": anomalies,
        "evidence": [row.id for row in current],
        "forecasts": forecast([row for row in rows if row.month <= month], 1)["forecasts"],
        "proposalIds": [proposal["id"] for proposal in proposals],
        "stages": [
            "usage_retrieved",
            "periods_compared",
            "drivers_ranked",
            "anomalies_checked",
            "demo_proposals_matched",
            "forecast_calculated",
            "report_persisted",
        ],
    }
    return Investigation(
        id=str(uuid4()), month=month, prompt=prompt, created_at=datetime.now(UTC).isoformat(), report=report
    )
