import json
from urllib.parse import parse_qs, urlparse

import httpx
import pytest

from app.core.config import Settings
from app.services import email as email_service


def use_mock_auth_transport(monkeypatch, handler):
    transport = httpx.MockTransport(handler)
    original_async_client = httpx.AsyncClient

    def create_client(*args, **kwargs):
        return original_async_client(*args, transport=transport, **kwargs)

    monkeypatch.setattr(email_service.httpx, "AsyncClient", create_client)


@pytest.mark.asyncio
async def test_supabase_invitation_uses_admin_key_and_preserves_acceptance_token(
    monkeypatch,
):
    captured = {}

    async def handle_request(request):
        captured["request"] = request
        captured["payload"] = json.loads(request.content)
        return httpx.Response(200, json={"id": "invited-user"})

    use_mock_auth_transport(monkeypatch, handle_request)
    settings = Settings(
        app_url="https://app.example.test",
        supabase_url="https://project.supabase.co/",
        supabase_secret_key="sb_secret_test-key",
    )

    await email_service.send_workspace_invitation(
        settings,
        "teammate@example.test",
        "Example Workspace",
        "opaque-invitation-token",
    )

    request = captured["request"]
    assert str(request.url) == "https://project.supabase.co/auth/v1/invite"
    assert request.headers["apikey"] == "sb_secret_test-key"
    assert "Authorization" not in request.headers
    payload = captured["payload"]
    assert payload["email"] == "teammate@example.test"
    assert payload["data"] == {"workspace_name": "Example Workspace"}
    redirect = urlparse(payload["redirect_to"])
    next_path = parse_qs(redirect.query)["next"][0]
    invite_url = urlparse(next_path)
    assert invite_url.path == "/accept-invitation"
    assert parse_qs(invite_url.fragment)["token"] == ["opaque-invitation-token"]


@pytest.mark.asyncio
async def test_existing_supabase_user_receives_passwordless_invitation_link(monkeypatch):
    requests = []

    async def handle_request(request):
        requests.append((request.url.path, request.headers, json.loads(request.content)))
        if request.url.path.endswith("/invite"):
            return httpx.Response(422, json={"code": "email_exists"})
        return httpx.Response(200, json={"message_id": "email"})

    use_mock_auth_transport(monkeypatch, handle_request)

    await email_service.send_workspace_invitation(
        Settings(
            app_url="https://app.example.test",
            supabase_url="https://project.supabase.co",
            supabase_service_role_key="legacy-server-key",
        ),
        "existing@example.test",
        "Example Workspace",
        "one-use-token",
    )

    assert [path for path, _, _ in requests] == [
        "/auth/v1/invite",
        "/auth/v1/otp",
    ]
    assert requests[0][1]["Authorization"] == "Bearer legacy-server-key"
    assert requests[1][1]["Authorization"] == "Bearer legacy-server-key"
    assert requests[1][2]["create_user"] is False
    assert requests[1][2]["email"] == "existing@example.test"


def test_supabase_invitation_requires_a_server_only_key():
    assert not email_service.email_is_configured(
        Settings(supabase_url="https://project.supabase.co")
    )
