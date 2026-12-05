from sqlalchemy.orm import Session

from app.models import ModelRate


def calculate_cost(
    rate: ModelRate, input_tokens: int, cached_input_tokens: int, output_tokens: int, reasoning_tokens: int
) -> float:
    uncached = max(input_tokens - cached_input_tokens, 0)
    total = (
        uncached * rate.input_per_1m
        + cached_input_tokens * rate.cached_input_per_1m
        + output_tokens * rate.output_per_1m
        + reasoning_tokens * rate.reasoning_per_1m
    ) / 1_000_000
    return round(total, 8)


def price_usage(db: Session, payload: dict) -> float:
    rate = db.query(ModelRate).filter(ModelRate.model == payload["model"], ModelRate.active.is_(True)).first()
    if not rate:
        raise ValueError(f"No active rate card for model '{payload['model']}'")
    return calculate_cost(
        rate,
        payload["input_tokens"],
        payload.get("cached_input_tokens", 0),
        payload["output_tokens"],
        payload.get("reasoning_tokens", 0),
    )
