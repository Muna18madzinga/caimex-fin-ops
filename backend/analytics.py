from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from .models import Usage

COST_FIELDS = ("cost", "costInput", "costCached", "costOutput", "costReasoning")
TOTAL_FIELDS = COST_FIELDS + (
    "requests", "inputTokens", "cachedInputTokens", "outputTokens", "reasoningTokens",
    "tasks", "errors",
)


def totals(rows: list[Usage]) -> dict:
    result = {field: sum(getattr(row, field) for row in rows) for field in TOTAL_FIELDS}
    return {
        field: float(value) if field in COST_FIELDS else value
        for field, value in result.items()
    }


def month_shift(month: str, n: int) -> str:
    year, number = map(int, month.split("-"))
    whole, remainder = divmod(year * 12 + number - 1 + n, 12)
    return f"{whole:04}-{remainder + 1:02}"


def period_rows(rows: list[Usage], period: str) -> tuple[list[Usage], list[Usage] | None]:
    if not rows or period == "last-12-months":
        return rows, None
    current_month = max(row.month for row in rows)
    if period == "ytd":
        return [row for row in rows if row.month.startswith(current_month[:4])], None
    width = 1 if period == "this-month" else 3
    start = month_shift(current_month, 1 - width)
    prior = month_shift(start, -width)
    return (
        [row for row in rows if row.month >= start],
        [row for row in rows if prior <= row.month < start],
    )


def forecast(rows: list[Usage], horizon: int = 4, adoption: float = 0) -> dict:
    if not rows:
        return {"actuals": [], "forecasts": [], "method": "14-day cost run rate"}
    actuals: dict[str, Decimal] = defaultdict(Decimal)
    by_department: dict[str, Decimal] = defaultdict(Decimal)
    last = date.fromisoformat(max(row.date for row in rows))
    first = max(last - timedelta(days=13), date.fromisoformat(min(row.date for row in rows)))
    window_days = (last - first).days + 1
    for row in rows:
        actuals[row.month] += row.cost
        if row.date >= first.isoformat():
            by_department[row.department] += row.cost
    points = []
    for offset in range(1, horizon + 1):
        month = month_shift(last.isoformat()[:7], offset)
        days = (date.fromisoformat(month_shift(month, 1) + "-01") - date.fromisoformat(month + "-01")).days
        departments = {
            name: float(value / window_days * days) * (1 + adoption) ** offset
            for name, value in by_department.items()
        }
        points.append({"month": month, "forecast": sum(departments.values()), "departments": departments})
    return {
        "actuals": [{"month": key, "actual": float(val)} for key, val in sorted(actuals.items())],
        "forecasts": points,
        "method": f"{window_days}-day cost run rate with monthly scenario growth",
    }
