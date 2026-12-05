from decimal import Decimal

from sqlalchemy import JSON, BigInteger, CheckConstraint, Index, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class Usage(Base):
    __tablename__ = "usage"
    __table_args__ = (
        CheckConstraint("requests >= tasks AND requests >= errors AND requests >= 0"),
        CheckConstraint(
            "\"inputTokens\" >= 0 AND \"cachedInputTokens\" >= 0 AND \"outputTokens\" >= 0 "
            "AND \"reasoningTokens\" >= 0"
        ),
        Index("usage_workload_date", "workloadId", "date"),
    )

    id: Mapped[str] = mapped_column(String(120), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(36), index=True, default="demo", nullable=False)
    date: Mapped[str] = mapped_column(String(10), index=True)
    month: Mapped[str] = mapped_column(String(7), index=True)
    workloadId: Mapped[str] = mapped_column(String(80))
    department: Mapped[str] = mapped_column(String(80), index=True)
    project: Mapped[str] = mapped_column(String(120))
    provider: Mapped[str] = mapped_column(String(80), index=True)
    model: Mapped[str] = mapped_column(String(80), index=True)
    requests: Mapped[int] = mapped_column(BigInteger)
    inputTokens: Mapped[int] = mapped_column(BigInteger)
    cachedInputTokens: Mapped[int] = mapped_column(BigInteger)
    outputTokens: Mapped[int] = mapped_column(BigInteger)
    reasoningTokens: Mapped[int] = mapped_column(BigInteger)
    costInput: Mapped[Decimal] = mapped_column(Numeric(24, 8))
    costCached: Mapped[Decimal] = mapped_column(Numeric(24, 8))
    costOutput: Mapped[Decimal] = mapped_column(Numeric(24, 8))
    costReasoning: Mapped[Decimal] = mapped_column(Numeric(24, 8))
    cost: Mapped[Decimal] = mapped_column(Numeric(24, 8))
    tasks: Mapped[int] = mapped_column(BigInteger)
    errors: Mapped[int] = mapped_column(BigInteger)
    p50LatencyMs: Mapped[int] = mapped_column(BigInteger)
    synthetic: Mapped[bool]


class Investigation(Base):
    __tablename__ = "investigations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(36), index=True, default="demo", nullable=False)
    month: Mapped[str] = mapped_column(String(7), index=True)
    prompt: Mapped[str] = mapped_column(String(2000))
    created_at: Mapped[str] = mapped_column(String(40), index=True)
    report: Mapped[dict] = mapped_column(JSON)
