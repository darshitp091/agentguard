import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration

from app.core.config import Settings
from app.core.observability import initialize_sentry


def test_sentry_is_not_initialized_without_a_dsn(monkeypatch):
    def fail_if_initialized(**_kwargs):
        raise AssertionError("Sentry must remain disabled without a DSN")

    monkeypatch.setattr(sentry_sdk, "init", fail_if_initialized)

    initialize_sentry(Settings(sentry_dsn="  "))


def test_sentry_is_not_initialized_in_test_environment(monkeypatch):
    def fail_if_initialized(**_kwargs):
        raise AssertionError("Sentry must remain disabled in tests")

    monkeypatch.setattr(sentry_sdk, "init", fail_if_initialized)

    initialize_sentry(
        Settings(
            app_env="test",
            sentry_dsn="https://public@example.ingest.sentry.io/1",
        )
    )


def test_sentry_initialization_disables_pii_and_tracing(monkeypatch):
    captured: dict = {}

    monkeypatch.setattr(sentry_sdk, "init", lambda **kwargs: captured.update(kwargs))

    initialize_sentry(
        Settings(
            app_env="development",
            sentry_dsn="https://public@example.ingest.sentry.io/1",
        )
    )

    assert captured["dsn"] == "https://public@example.ingest.sentry.io/1"
    assert captured["environment"] == "development"
    assert captured["data_collection"]["user_info"] is False
    assert captured["data_collection"]["http_headers"]["request"]["mode"] == "off"
    assert captured["data_collection"]["cookies"]["mode"] == "off"
    assert captured["data_collection"]["url_query_params"]["mode"] == "off"
    assert captured["data_collection"]["http_bodies"] == []
    assert captured["data_collection"]["stack_frame_variables"] is False
    assert captured["traces_sample_rate"] == 0.0
    integration = next(
        item for item in captured["integrations"] if isinstance(item, FastApiIntegration)
    )
    assert integration.failed_request_status_codes == {500}
