from datetime import UTC, datetime, timedelta

from app.database import Base, SessionLocal, engine
from app.models import ModelRate, UsageRecord
from app.services.costing import calculate_cost

Base.metadata.create_all(bind=engine)
db = SessionLocal()
rates = [
    ModelRate(
        provider="OpenAI",
        model="gpt-6-astra-demo",
        input_per_1m=5.0,
        cached_input_per_1m=1.0,
        output_per_1m=15.0,
        reasoning_per_1m=15.0,
        quality_score=96.8,
        p50_latency_ms=7800,
    ),
    ModelRate(
        provider="Anthropic",
        model="claude-sonnet-demo",
        input_per_1m=3.0,
        cached_input_per_1m=0.3,
        output_per_1m=15.0,
        reasoning_per_1m=15.0,
        quality_score=96.2,
        p50_latency_ms=2400,
    ),
    ModelRate(
        provider="Anthropic",
        model="claude-haiku-demo",
        input_per_1m=0.8,
        cached_input_per_1m=0.08,
        output_per_1m=4.0,
        reasoning_per_1m=4.0,
        quality_score=95.2,
        p50_latency_ms=610,
    ),
    ModelRate(
        provider="Google",
        model="gemini-flash-demo",
        input_per_1m=0.5,
        cached_input_per_1m=0.05,
        output_per_1m=2.0,
        reasoning_per_1m=2.0,
        quality_score=93.1,
        p50_latency_ms=480,
    ),
]
for rate in rates:
    if not db.query(ModelRate).filter_by(model=rate.model).first():
        db.add(rate)
db.commit()
rate_map = {r.model: r for r in db.query(ModelRate).all()}
if db.query(UsageRecord).count() == 0:
    now = datetime.now(UTC)
    samples = [
        ("Customer Support", "Support Triage Agent", "OpenAI", "gpt-6-astra-demo", 950000, 130000, 3000, 18000, 96.8),
        ("Legal & Compliance", "Contract Review Agent", "OpenAI", "gpt-6-astra-demo", 520000, 95000, 1200, 12000, 96.8),
        ("Engineering", "Code Review Agent", "Anthropic", "claude-sonnet-demo", 340000, 70000, 500, 9000, 96.2),
        ("Finance", "Invoice Extraction Agent", "Anthropic", "claude-sonnet-demo", 210000, 42000, 0, 7000, 96.2),
    ]
    for dept, agent, provider, model, inp, out, cached, reasoning, quality in samples:
        rate = rate_map[model]
        for day in range(1, 29):
            cost = calculate_cost(rate, inp, cached, out, reasoning)
            db.add(
                UsageRecord(
                    occurred_at=now - timedelta(days=28 - day),
                    department=dept,
                    agent_name=agent,
                    provider=provider,
                    model=model,
                    input_tokens=inp,
                    cached_input_tokens=cached,
                    output_tokens=out,
                    reasoning_tokens=reasoning,
                    requests=1000 + day * 10,
                    tasks_completed=950 + day * 9,
                    latency_ms=rate.p50_latency_ms,
                    quality_score=quality,
                    cost_usd=cost,
                )
            )
    db.commit()
print(f"Seeded {db.query(ModelRate).count()} model rates and {db.query(UsageRecord).count()} usage records.")
db.close()
