"""Unit tests for the attribution engine (the product's core IP).

These tests pin the clustering and cost rules for human review per
`specs/backend.md` and `specs/skills.md` — any change to the math in
`app/services/attribution.py` must update them deliberately.
"""

from datetime import UTC, datetime
from decimal import Decimal

from app.services.attribution import (
    AttributionEvent,
    compute_task_metrics,
    event_cost,
    unit_costs,
)


def make(
    event_type: str = "llm_call",
    model: str | None = "gpt-4o",
    input_tokens: int = 0,
    output_tokens: int = 0,
    explicit_cost: Decimal | None = None,
    occurred_at: datetime | None = None,
) -> AttributionEvent:
    return AttributionEvent(
        event_type=event_type,
        model=model,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        explicit_cost=explicit_cost,
        occurred_at=occurred_at,
    )


def test_provider_reported_cost_is_used():
    event = make(input_tokens=1_000_000, output_tokens=0, explicit_cost=Decimal("0.01"))
    cost, priced = event_cost(event)
    assert cost == Decimal("0.01")
    assert priced is True


def test_model_without_provider_reported_cost_remains_unpriced():
    event = make(model="gpt-4o-mini", input_tokens=2_000_000, output_tokens=1_000_000)
    cost, priced = event_cost(event)
    assert priced is False
    assert cost == Decimal(0)


def test_unknown_model_reports_unpriced_not_zero():
    event = make(model="mystery-model-v9", input_tokens=1_000_000)
    cost, priced = event_cost(event)
    assert cost == Decimal(0)
    assert priced is False


def test_no_unverified_model_rates_are_enabled():
    assert unit_costs("gpt-4o") is None
    assert unit_costs(None) is None


def test_metrics_sum_cost_tokens_and_retries():
    ts = datetime(2026, 11, 29, tzinfo=UTC)
    metrics = compute_task_metrics(
        [
            make(input_tokens=1_000_000, occurred_at=ts),
            make(event_type="retry", input_tokens=1_000_000, occurred_at=ts),
            make(event_type="tool_call", explicit_cost=Decimal("1.50"), occurred_at=ts),
        ]
    )
    # Only the provider-reported tool cost is included.
    assert metrics.total_cost == Decimal("1.50")
    assert metrics.input_tokens == 2_000_000
    assert metrics.retry_count == 1
    assert metrics.unpriced_models == frozenset({"gpt-4o"})
    assert metrics.unpriced_event_count == 2


def test_model_switch_counting_is_chronological():
    ts = datetime(2026, 11, 29, tzinfo=UTC)
    metrics = compute_task_metrics(
        [
            make(model="gpt-4o", occurred_at=ts),
            make(model="claude-3-5-sonnet", occurred_at=ts),
            make(model="gpt-4o", occurred_at=ts),
        ]
    )
    assert metrics.model_switch_count == 2


def test_timestampless_events_order_last():
    ts = datetime(2026, 11, 29, tzinfo=UTC)
    metrics = compute_task_metrics(
        [
            make(model="gpt-4o", occurred_at=None),
            make(model="claude-3-5-haiku", occurred_at=ts),
        ]
    )
    assert metrics.started_at == ts
    assert metrics.completed_at == ts
    assert metrics.model_switch_count == 1


def test_empty_and_timestampless_inputs():
    empty = compute_task_metrics([])
    assert empty.total_cost == Decimal(0)
    assert empty.started_at is None
    assert empty.completed_at is None
    untimestamped = compute_task_metrics([make()])
    assert untimestamped.started_at is None
    assert untimestamped.unpriced_event_count == 1


def test_missing_model_and_cost_is_still_counted_as_unpriced():
    metrics = compute_task_metrics([make(model=None)])
    assert metrics.total_cost == Decimal(0)
    assert metrics.unpriced_event_count == 1
    assert metrics.unpriced_models == frozenset()
