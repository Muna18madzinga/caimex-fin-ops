from decimal import Decimal

from backend.ingestion import UsageSubmission
from backend.pricing import price_tokens
from backend.seed import load_fixture
from pydantic import ValidationError
import pytest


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
            id="test", date="2026-11-30", model="gpt-6.1-sol", workloadId="test",
            requests=1, totalInputTokens=25, cachedInputTokens=26, totalOutputTokens=4,
        )


def test_fixture_proposals_have_a_replay_window():
    fixture = load_fixture()
    assert fixture["synthetic"]
    assert fixture["usage"]
    assert len({row["id"] for row in fixture["usage"]}) == len(fixture["usage"])
    assert all(proposal["id"] in fixture["replays"] for proposal in fixture["proposals"])
