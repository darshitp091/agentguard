from types import TracebackType
from typing import Any, Self
from uuid import UUID

import pytest
from fastapi import HTTPException

from app.core import auth
from app.core.config import Settings

USER_ID = "7d783f2a-e291-4b9c-9fb5-2921841e7558"


class FakeResponse:
    def __init__(self, status_code: int, payload: dict[str, Any]) -> None:
        self.status_code = status_code
        self._payload = payload

    def json(self) -> dict[str, Any]:
        return self._payload


class FakeAsyncClient:
    response: FakeResponse
    requests: list[tuple[str, dict[str, str]]]

    def __init__(self, *, timeout: float) -> None:
        assert timeout == 8

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(
        self,
        _exc_type: type[BaseException] | None,
        _exc: BaseException | None,
        _traceback: TracebackType | None,
    ) -> None:
        return None

    async def get(self, url: str, *, headers: dict[str, str]) -> FakeResponse:
        type(self).requests.append((url, headers))
        return self.response


def configure_auth(
    monkeypatch: pytest.MonkeyPatch,
    response: FakeResponse,
) -> type[FakeAsyncClient]:
    client = FakeAsyncClient
    client.response = response
    client.requests = []
    monkeypatch.setattr(
        auth,
        "get_settings",
        lambda: Settings(
            supabase_url="https://project.supabase.co",
            supabase_publishable_key="publishable-test-key",
        ),
    )
    monkeypatch.setattr(auth.httpx, "AsyncClient", client)
    return client


@pytest.mark.asyncio
async def test_authenticated_user_uses_supabase_verified_identity(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client = configure_auth(
        monkeypatch,
        FakeResponse(
            200,
            {
                "id": USER_ID,
                "email": "user@example.com",
                "email_confirmed_at": "2026-12-01T10:00:00Z",
            },
        ),
    )

    identity = await auth.require_authenticated_user("Bearer access-token")

    assert identity.auth_user_id == UUID(USER_ID)
    assert identity.email == "user@example.com"
    assert client.requests == [
        (
            "https://project.supabase.co/auth/v1/user",
            {
                "apikey": "publishable-test-key",
                "Authorization": "Bearer access-token",
            },
        )
    ]


@pytest.mark.asyncio
async def test_authenticated_user_rejects_unverified_email(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    configure_auth(
        monkeypatch,
        FakeResponse(
            200,
            {"id": USER_ID, "email": "user@example.com", "email_confirmed_at": None},
        ),
    )

    with pytest.raises(HTTPException) as error:
        await auth.require_authenticated_user("Bearer access-token")

    assert error.value.status_code == 403


@pytest.mark.asyncio
async def test_authenticated_user_rejects_invalid_access_token(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    configure_auth(monkeypatch, FakeResponse(401, {}))

    with pytest.raises(HTTPException) as error:
        await auth.require_authenticated_user("Bearer invalid-token")

    assert error.value.status_code == 401
