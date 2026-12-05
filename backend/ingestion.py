from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from .auth import Principal, require_roles
from .database import get_db
from .models import Usage
from .pricing import price_tokens
from .seed import load_fixture

router = APIRouter(prefix="/api/v1", tags=["usage"])
TokenCount = Annotated[int, Field(strict=True, ge=0, le=1_000_000_000_000_000)]


class UsageSubmission(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    date: date
    workloadId: str = Field(min_length=1, max_length=80)
    model: str = Field(min_length=1, max_length=80)
    requests: TokenCount
    totalInputTokens: TokenCount
    cachedInputTokens: TokenCount = 0
    totalOutputTokens: TokenCount
    reasoningTokens: TokenCount = 0
    tasks: TokenCount = 0
    errors: TokenCount = 0
    p50LatencyMs: TokenCount = 0

    @model_validator(mode="after")
    def validate_token_categories(self):
        if self.cachedInputTokens > self.totalInputTokens:
            raise ValueError("cachedInputTokens cannot exceed totalInputTokens")
        if self.reasoningTokens > self.totalOutputTokens:
            raise ValueError("reasoningTokens cannot exceed totalOutputTokens")
        if self.tasks + self.errors > self.requests:
            raise ValueError("tasks plus errors cannot exceed requests")
        return self


def build_usage(body: UsageSubmission) -> dict:
    fixture = load_fixture()
    workload = next((row for row in fixture["workloads"] if row["id"] == body.workloadId), None)
    model = next((row for row in fixture["models"] if row["id"] == body.model), None)
    if not workload or not model:
        raise HTTPException(422, "Usage must reference a known workload and model")
    uncached = body.totalInputTokens - body.cachedInputTokens
    output = body.totalOutputTokens - body.reasoningTokens
    if body.reasoningTokens and not model["reportsReasoningTokens"]:
        raise HTTPException(422, "This model does not report reasoning tokens separately")
    amounts = price_tokens(body.model, uncached, body.cachedInputTokens, output, body.reasoningTokens)
    details = body.model_dump(exclude={"date", "totalInputTokens", "totalOutputTokens"})
    return {
        **details,
        **amounts,
        "date": body.date.isoformat(),
        "month": body.date.strftime("%Y-%m"),
        "department": workload["department"],
        "project": workload["project"],
        "provider": model["provider"],
        "inputTokens": uncached,
        "outputTokens": output,
        "synthetic": False,
    }


@router.post("/usage", status_code=201)
def ingest_usage(
    body: UsageSubmission,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[Principal, Depends(require_roles("org_admin", "ai_engineer"))],
) -> dict:
    values = build_usage(body)
    values["organization_id"] = user.organization_id
    dialect = db.get_bind().dialect.name
    insert = pg_insert if dialect == "postgresql" else sqlite_insert
    statement = insert(Usage).values(**values).on_conflict_do_nothing(index_elements=[Usage.id])
    result = db.execute(statement)
    if not result.rowcount:
        previous = db.get(Usage, body.id)
        identity_fields = (key for key in values if not key.startswith("cost"))
        if previous is None or any(getattr(previous, key) != values[key] for key in identity_fields):
            raise HTTPException(409, "This usage id already identifies different data")
    db.commit()
    return {"id": body.id, "created": bool(result.rowcount)}
