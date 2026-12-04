"""Attribution engine: clusters ingested events into tasks and computes cost.

Core product IP per `specs/backend.md`. HUMAN REVIEW REQUIRED for the clustering
and cost rules (`specs/skills.md`): every function here is deliberately small,
pure, and unit-tested so a reviewer can audit the math without touching HTTP or
database code.

Cost rule:
- If an event carries an explicit `cost`, it is used verbatim.
- Events without an explicit provider-reported cost are unpriced. Token counts
  are retained, but they are never converted into cost using unverified rates.

Deduplication and idempotency hashing live in `services/ingestion.py`
(`specs/hashing.md`); this module only does math on already-ingested events.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from typing import Final

MODEL_UNIT_COSTS_PER_MILLION: Final[dict[str, tuple[Decimal, Decimal]]] = {}


@dataclass(frozen=True, slots=True)
class AttributionEvent:
    event_type: str
    model: str | None
    input_tokens: int
    output_tokens: int
    explicit_cost: Decimal | None
    occurred_at: datetime | None


@dataclass(frozen=True, slots=True)
class TaskMetrics:
    total_cost: Decimal
    input_tokens: int
    output_tokens: int
    retry_count: int
    model_switch_count: int
    started_at: datetime | None
    completed_at: datetime | None
    unpriced_event_count: int
    unpriced_models: frozenset[str] = field(default_factory=frozenset)


def unit_costs(model: str | None) -> tuple[Decimal, Decimal] | None:
    """Return a verified model rate, if one has been explicitly configured."""
    if not model:
        return None
    normalized = model.strip().lower()
    # Longest prefix wins so "gpt-4o-mini" never matches "gpt-4o".
    for prefix in sorted(MODEL_UNIT_COSTS_PER_MILLION, key=len, reverse=True):
        if normalized.startswith(prefix):
            return MODEL_UNIT_COSTS_PER_MILLION[prefix]
    return None


def event_cost(event: AttributionEvent) -> tuple[Decimal, bool]:
    """Return (cost, priced) for one event. `priced` is False when the model is
    unknown and no explicit cost was supplied."""
    if event.explicit_cost is not None:
        return event.explicit_cost, True
    prices = unit_costs(event.model)
    if prices is None:
        return Decimal(0), False
    input_cost, output_cost = prices
    cost = input_cost * event.input_tokens + output_cost * event.output_tokens
    return cost / Decimal(1000000), True


def ordered_events(events: Sequence[AttributionEvent]) -> list[AttributionEvent]:
    """Chronological order; events without a timestamp go last, stable by input order."""
    return sorted(
        events,
        key=lambda event: (event.occurred_at is None, event.occurred_at or datetime.min),
    )


def compute_task_metrics(events: Sequence[AttributionEvent]) -> TaskMetrics:
    """Cluster a task's events into its cost/retry/model-switch metrics.

    Clustering rule (the IP to review): events are ordered by `occurred_at`
    (timestampless events last); retries are counted from `retry` events;
    model switches are counted as changes of model between consecutive priced
    `llm_call` events; total cost is the sum of per-event cost.
    """
    ordered = ordered_events(events)
    total_cost = Decimal(0)
    input_tokens = 0
    output_tokens = 0
    retry_count = 0
    model_switch_count = 0
    unpriced_event_count = 0
    last_model: str | None = None
    unpriced: set[str] = set()

    for event in ordered:
        input_tokens += event.input_tokens
        output_tokens += event.output_tokens
        if event.event_type == "retry":
            retry_count += 1
        if event.event_type == "llm_call" and event.model:
            if last_model is not None and event.model != last_model:
                model_switch_count += 1
            last_model = event.model
        cost, priced = event_cost(event)
        total_cost += cost
        if not priced:
            unpriced_event_count += 1
            if event.model:
                unpriced.add(event.model)

    timestamps = [event.occurred_at for event in ordered if event.occurred_at is not None]
    return TaskMetrics(
        total_cost=total_cost,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        retry_count=retry_count,
        model_switch_count=model_switch_count,
        started_at=timestamps[0] if timestamps else None,
        completed_at=timestamps[-1] if timestamps else None,
        unpriced_event_count=unpriced_event_count,
        unpriced_models=frozenset(unpriced),
    )
