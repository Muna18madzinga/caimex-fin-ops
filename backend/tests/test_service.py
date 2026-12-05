from decimal import Decimal

import pytest
from pydantic import ValidationError

from backend.ingestion import UsageSubmission
from backend.pricing import price_tokens
from backend.seed import load_fixture


def test_prices_partitioned_tokens_without_double_billing():
    amounts = price_tokens("gpt-6.1-sol", 750_000, 250_000, 100_000, 50_000)
    assert amounts["costInput"] == Decimal("1.5")
    assert amounts["costCached"] == Decimal("0.025")
    assert amounts["costOutput"] == Decimal("1")
    assert amounts["costReasoning"] == Decimal("0.5")
    assert amounts["cost"] == Decimal("3.025")


def test_cached_cannot_exceed_total_input():
    with pytest.raises(ValidationError, match="cachedInputTokens cannot exceed totalInputTokens"):
        UsageSubmission(
            id="test",
            date="2026-11-30",
            model="gpt-6.1-sol",
            workloadId="test",
            requests=1,
            totalInputTokens=25,
            cachedInputTokens=26,
            totalOutputTokens=4,
        )


def test_fixture_proposals_have_a_replay_window():
    fixture = load_fixture()
    assert fixture["synthetic"]
    assert fixture["usage"]
    assert len({row["id"] for row in fixture["usage"]}) == len(fixture["usage"])
    assert all(proposal["id"] in fixture["replays"] for proposal in fixture["proposals"])


def test_twelve_month_summary_is_bounded():
    from types import SimpleNamespace

    from backend.analytics import period_rows

    rows = [SimpleNamespace(month=month) for month in ("2025-11", "2025-12", "2026-11")]
    current, comparison = period_rows(rows, "last-12-months")
    assert [row.month for row in current] == ["2025-12", "2026-11"]
    assert comparison is None


def test_investigation_reports_workloads_missing_from_current_period():
    from types import SimpleNamespace

    from backend.analytics import TOTAL_FIELDS
    from backend.investigation import investigate

    costs = {field: Decimal(0) for field in TOTAL_FIELDS}
    prior = SimpleNamespace(
        **{**costs, "cost": Decimal(12)},
        id="prior",
        month="2026-10",
        date="2026-10-31",
        department="engineering",
        workloadId="ended",
    )
    current = SimpleNamespace(
        **{**costs, "cost": Decimal(4)},
        id="now",
        month="2026-11",
        date="2026-11-01",
        department="engineering",
        workloadId="started",
    )
    report = investigate([prior, current], "2026-11", "Investigate").report
    assert report["change"] == -8
    assert {row["workloadId"]: row["delta"] for row in report["contributions"]} == {"started": 4, "ended": -12}
