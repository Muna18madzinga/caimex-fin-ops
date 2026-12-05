from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Usage
from .seed import load_fixture

MILLION = Decimal(1_000_000)


def price_tokens(model_id: str, uncached: int, cached: int, output: int, reasoning: int) -> dict:
    rate = next(model for model in load_fixture()["models"] if model["id"] == model_id)
    input_rate = Decimal(str(rate["inputPerM"]))
    output_rate = Decimal(str(rate["outputPerM"]))
    cached_price = rate["cachedInputPerM"]
    cached_rate = input_rate if cached_price is None else Decimal(str(cached_price))
    amounts = {
        "costInput": uncached * input_rate / MILLION,
        "costCached": cached * cached_rate / MILLION,
        "costOutput": output * output_rate / MILLION,
        "costReasoning": reasoning * output_rate / MILLION,
    }
    return {"cost": sum(amounts.values()), **amounts}


def projected_cost(row: Usage, policy: dict) -> Decimal:
    kind = policy["type"]
    if kind == "batch":
        return row.cost / 2
    if kind == "split":
        share = Decimal(str(policy["tokenShare"]))
        moved = [
            scaled(tokens, share)
            for tokens in (
                row.inputTokens,
                row.cachedInputTokens,
                row.outputTokens,
                row.reasoningTokens,
            )
        ]
        return row.cost * (1 - share) + price_tokens(policy["model"], *moved)["cost"]
    all_input = row.inputTokens + row.cachedInputTokens
    cached = scaled(all_input, Decimal(str(policy["cacheShare"])))
    reasoning = 0 if policy.get("dropReasoning") else row.reasoningTokens
    tokens = (all_input - cached, cached, row.outputTokens, reasoning)
    if kind == "cache":
        return price_tokens(row.model, *tokens)["cost"]
    if kind != "route":
        raise ValueError(f"Unsupported sandbox policy {kind!r}")
    result = price_tokens(policy["primary"], *tokens)["cost"]
    if policy.get("fallback"):
        result += Decimal(str(policy.get("escalationShare", 0))) * price_tokens(policy["fallback"], *tokens)["cost"]
    return result


def scaled(amount: int, share: Decimal) -> int:
    return int((amount * share).to_integral_value(rounding=ROUND_HALF_UP))


def replay(db: Session, proposal: dict) -> dict | None:
    fixture = load_fixture()["replays"][proposal["id"]]
    start, end = fixture["from"], fixture["to"]
    rows = list(
        db.scalars(
            select(Usage).where(
                Usage.date.between(start, end),
                Usage.workloadId.in_(proposal["workloadIds"]),
            )
        )
    )
    if not rows:
        return None
    actual = sum(row.cost for row in rows)
    projected = sum(projected_cost(row, proposal["policy"]) for row in rows)
    savings = actual - projected
    return {
        "from": start,
        "to": end,
        "days": (date.fromisoformat(end) - date.fromisoformat(start)).days + 1,
        "requests": sum(row.requests for row in rows),
        "actualCost": float(actual),
        "replayedCost": float(projected),
        "savings": float(savings),
        "savingsPct": float(savings / actual) if actual else 0,
    }
