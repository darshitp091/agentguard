import json

import httpx
import pytest

from agentguard_sdk import AgentGuardClient, AgentGuardTask


def test_upload_uses_key_and_discards_unapproved_event_fields() -> None:
    requests: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(
            200,
            json={
                "accepted": 1,
                "skipped_duplicates": 0,
                "task_ids": ["task-id"],
                "workflow_ids": ["workflow-id"],
            },
        )

    secret = "ag_live_test-secret"
    http = httpx.Client(
        base_url="https://api.agentguard.test",
        transport=httpx.MockTransport(handle),
    )
    client = AgentGuardClient(
        api_key=secret,
        workspace_slug="my-workspace",
        base_url="https://api.agentguard.test",
        http_client=http,
    )
    result = client.upload(
        [
            {
                "event": "llm_call",
                "task_ref": "task-1",
                "workflow": "support",
                "input_tokens": 2,
                "output_tokens": 3,
                "prompt": "must not leave the process",
            }
        ]
    )

    assert result["accepted"] == 1
    assert requests[0].url.path == "/api/v1/w/my-workspace/ingest/upload"
    assert requests[0].headers["X-AgentGuard-Key"] == secret
    body = json.loads(requests[0].content)
    assert "prompt" not in body["events"][0]
    assert body["events"][0]["task_ref"] == "task-1"
    http.close()


def test_task_context_preserves_multi_agent_correlation() -> None:
    http = httpx.Client(
        base_url="https://api.agentguard.test",
        transport=httpx.MockTransport(
            lambda request: httpx.Response(
                200,
                json={
                    "accepted": 2,
                    "skipped_duplicates": 0,
                    "task_ids": ["task-id"],
                    "workflow_ids": ["workflow-id"],
                },
            )
        ),
    )
    client = AgentGuardClient(
        api_key="ag_live_test-secret",
        workspace_slug="workspace",
        base_url="https://api.agentguard.test",
        http_client=http,
    )
    task = client.task("support", task_ref="logical-task", agent_name="coordinator")
    assert isinstance(task, AgentGuardTask)
    child = task.child("researcher")
    child.record_tool("search", span_id="span-2", parent_span_id="span-1")
    task.record_llm(model="gpt-4o", input_tokens=4, output_tokens=2, span_id="span-1")
    assert {event["task_ref"] for event in task._events + child._events} == {"logical-task"}
    assert task._events[0]["agent_name"] == "coordinator"
    assert child._events[0]["agent_name"] == "researcher"
    assert child._events[0]["parent_span_id"] == "span-1"
    http.close()


def test_upload_chunks_at_api_limit() -> None:
    counts: list[int] = []

    def handle(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content)
        counts.append(len(payload["events"]))
        rejected = (
            [
                {
                    "entry_index": 0,
                    "error_code": "value_error",
                    "message": "invalid record",
                    "fingerprint": "a" * 64,
                    "quarantine_id": "quarantine-id",
                }
            ]
            if len(payload["events"]) == 1
            else []
        )
        return httpx.Response(
            200,
            json={
                "accepted": len(payload["events"]),
                "skipped_duplicates": 0,
                "task_ids": [],
                "workflow_ids": [],
                "rejected": rejected,
            },
        )

    http = httpx.Client(
        base_url="https://api.agentguard.test",
        transport=httpx.MockTransport(handle),
    )
    client = AgentGuardClient(
        api_key="ag_live_test-secret",
        workspace_slug="workspace",
        base_url="https://api.agentguard.test",
        http_client=http,
    )
    events = [
        {
            "event": "tool_call",
            "task_ref": f"task-{index}",
            "workflow": "support",
        }
        for index in range(1001)
    ]

    result = client.upload(events)

    assert counts == [1000, 1]
    assert result["accepted"] == 1001
    assert result["rejected"][0]["entry_index"] == 1000
    http.close()


def test_client_rejects_non_https_remote_url_and_invalid_usage() -> None:
    with pytest.raises(ValueError, match="HTTPS"):
        AgentGuardClient(
            api_key="ag_live_test-secret",
            workspace_slug="workspace",
            base_url="http://api.example.test",
        )

    with pytest.raises(ValueError, match="usage counts"):
        from agentguard_sdk.providers import provider_usage

        provider_usage("openai", {"usage": {"prompt_tokens": -1, "completion_tokens": 0}})


def test_event_rejects_timezone_naive_timestamps() -> None:
    client = AgentGuardClient(
        api_key="ag_live_test-secret",
        workspace_slug="workspace",
        base_url="https://api.agentguard.test",
        http_client=httpx.Client(
            base_url="https://api.agentguard.test",
            transport=httpx.MockTransport(lambda request: httpx.Response(200, json={})),
        ),
    )
    with pytest.raises(ValueError, match="UTC offset"):
        client.upload(
            [
                {
                    "event": "llm_call",
                    "workflow": "support",
                    "task_ref": "task-1",
                    "occurred_at": "2026-11-29T10:00:00",
                }
            ]
        )
    client._http.close()
