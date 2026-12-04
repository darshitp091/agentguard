from app.core.config import Settings, get_settings


def initialize_sentry(settings: Settings | None = None) -> None:
    config = settings or get_settings()
    dsn = config.sentry_dsn.strip()
    if not dsn or config.app_env.strip().casefold() == "test":
        return

    import sentry_sdk
    from sentry_sdk.integrations.fastapi import FastApiIntegration

    sentry_sdk.init(
        dsn=dsn,
        environment=config.app_env,
        data_collection={
            "user_info": False,
            "http_headers": {"request": {"mode": "off"}},
            "cookies": {"mode": "off"},
            "url_query_params": {"mode": "off"},
            "http_bodies": [],
            "database_query_data": False,
            "gen_ai": {"inputs": False, "outputs": False},
            "queues": False,
            "stack_frame_variables": False,
            "frame_context_lines": 0,
        },
        traces_sample_rate=0.0,
        integrations=[FastApiIntegration(failed_request_status_codes={500})],
    )
