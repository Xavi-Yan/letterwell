import json

import httpx
import pytest

from letterwell.config import Settings
from letterwell.provider import ProviderError, generate


def settings(**values):
    return Settings(_env_file=None, anthropic_api_key="test-only-key", **values)


async def test_calls_configured_model_and_joins_only_text_blocks():
    def provider(request):
        assert request.url == "https://api.anthropic.com/v1/messages"
        assert request.headers["x-api-key"] == "test-only-key"
        payload = json.loads(request.content)
        assert payload["model"] == "owners-model"
        assert payload["messages"] == [{"role": "user", "content": "Write a thank-you"}]
        assert "subject line" in payload["system"]
        return httpx.Response(
            200,
            json={
                "id": "msg_test",
                "type": "message",
                "role": "assistant",
                "model": "owners-model",
                "content": [
                    {"type": "thinking", "thinking": "hidden"},
                    {"type": "text", "text": "Hello,\n"},
                    {"type": "text", "text": "Thanks!"},
                ],
                "stop_reason": "end_turn",
                "usage": {"input_tokens": 10, "output_tokens": 8},
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(provider)) as client:
        assert (
            await generate(client, settings(anthropic_model="owners-model"), "Write a thank-you")
            == "Hello,\nThanks!"
        )


@pytest.mark.parametrize(
    ("status", "expected", "code"),
    [
        (401, 503, "provider_auth"),
        (403, 503, "provider_auth"),
        (404, 503, "provider_model"),
        (429, 429, "provider_rate_limit"),
        (500, 502, "provider_unavailable"),
        (400, 502, "provider_request"),
        (529, 502, "provider_unavailable"),
    ],
)
async def test_sanitizes_provider_errors_and_never_retries(status, expected, code):
    calls = []

    def provider(request):
        calls.append(request)
        return httpx.Response(status, json={"error": {"message": "secret upstream detail"}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(provider)) as client:
        with pytest.raises(ProviderError) as info:
            await generate(client, settings(), "private notes")
    assert info.value.status == expected and info.value.code == code
    assert "secret" not in str(info.value) and "private notes" not in str(info.value)
    assert len(calls) == 1


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"stop_reason": "end_turn", "content": []},
        {"stop_reason": "end_turn", "content": [{"type": "text", "text": " "}]},
        {"stop_reason": "end_turn", "content": [{"type": "text", "text": 42}]},
        {"stop_reason": "end_turn", "content": "bad"},
        [],
        {"content": [{"type": "text", "text": "cut off"}], "stop_reason": "max_tokens"},
        {"content": [{"type": "text", "text": "No"}], "stop_reason": "refusal"},
    ],
)
async def test_rejects_malformed_empty_or_incomplete_output(payload):
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(lambda request: httpx.Response(200, json=payload))
    ) as client:
        with pytest.raises(ProviderError):
            await generate(client, settings(), "private notes")


async def test_rejects_non_json_upstream_response():
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(
            lambda request: httpx.Response(200, text="<html>bad gateway</html>")
        )
    ) as client:
        with pytest.raises(ProviderError) as info:
            await generate(client, settings(), "private notes")
    assert info.value.status == 502


@pytest.mark.parametrize(
    ("exception", "expected"), [(httpx.ReadTimeout, 504), (httpx.ConnectError, 502)]
)
async def test_handles_network_failures(exception, expected):
    def provider(request):
        raise exception("internal host details", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(provider)) as client:
        with pytest.raises(ProviderError) as info:
            await generate(client, settings(), "private notes")
    assert info.value.status == expected
    assert "internal" not in str(info.value)
