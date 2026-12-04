import json
import logging
import threading
from types import SimpleNamespace

import httpx

from agentguard_sdk import AgentGuardClient
from agentguard_sdk.integrations.autogen import AgentGuardAutoGenHandler


def test_autogen_handler_records_usage_without_uploading_message_content() -> None:
    requests: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(
            200,
            json={
                "accepted": 1,
                "skipped_duplicates": 0,
                "task_ids": [],
                "workflow_ids": [],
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
    task = client.task("support")
    handler = AgentGuardAutoGenHandler("autogen")
    event = SimpleNamespace(
        kwargs={
            "type": "LLMCall",
            "prompt_tokens": 15,
            "completion_tokens": 7,
            "model": "gpt-4o",
            "agent_id": "assistant",
            "messages": [{"content": "private prompt"}],
            "response": {"content": "private output"},
        }
    )
    record = logging.LogRecord(
        name="autogen",
        level=logging.INFO,
        pathname="",
        lineno=1,
        msg=event,
        args=(),
        exc_info=None,
    )
    with handler.track(task):
        worker = threading.Thread(target=handler.emit, args=(record,))
        worker.start()
        worker.join()

    task.flush()

    uploaded_event = json.loads(requests[0].content)["events"][0]
    assert uploaded_event["input_tokens"] == 15
    assert uploaded_event["output_tokens"] == 7
    assert uploaded_event["model"] == "gpt-4o"
    assert "messages" not in uploaded_event
    assert "response" not in uploaded_event
    http.close()
