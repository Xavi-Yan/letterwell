import asyncio
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from letterwell.config import Settings
from letterwell.main import create_app


@pytest.fixture
def make_client():
    clients = []

    def factory(handler=None, **config):
        config.setdefault("anthropic_api_key", "test-only-key")
        app = create_app(
            Settings(_env_file=None, **config),
            transport=httpx.MockTransport(
                handler
                or (
                    lambda request: httpx.Response(
                        200,
                        json={
                            "content": [{"type": "text", "text": "Hello Sam,\nThank you!"}],
                            "stop_reason": "end_turn",
                        },
                    )
                )
            ),
        )
        client = TestClient(app)
        client.__enter__()
        clients.append(client)
        return client

    yield factory
    for client in reversed(clients):
        client.__exit__(None, None, None)


def test_structured_generation_and_legacy_contract(make_client):
    client = make_client()
    result = client.post(
        "/api/generate",
        json={"thoughts": "thank Sam", "tone": "warm", "context": "Meet Monday", "locale": "es-ES"},
    )
    assert result.status_code == 200
    assert result.json() == {"text": "Hello Sam,\nThank you!"}
    assert client.post("/api/generate", json={"prompt": "old client"}).status_code == 200


def test_health_and_readiness_do_not_contact_provider_or_expose_secrets(make_client):
    def unreachable(request):
        raise AssertionError("Health must not contact provider")

    client = make_client(unreachable, anthropic_api_key="")
    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 503
    assert client.post("/api/generate", json={"thoughts": "hello"}).status_code == 503
    client = make_client(unreachable, access_token="private-password")
    assert client.get("/ready").status_code == 200
    public = client.get("/api/config").json()
    assert public["requires_access_token"] is True
    assert "private-password" not in json.dumps(public) and "test-only-key" not in json.dumps(
        public
    )


def test_password_is_required_before_provider_or_body_parsing(make_client):
    client = make_client(access_token="safe-password")
    assert client.post("/api/generate", content="malformed").status_code == 401
    assert (
        client.post(
            "/api/generate", json={"thoughts": "hello"}, headers={"X-Access-Token": "wrong"}
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/generate", json={"thoughts": "hello"}, headers={"X-Access-Token": "safe-password"}
        ).status_code
        == 200
    )


def test_validation_does_not_echo_private_input(make_client):
    client = make_client()
    result = client.post("/api/generate", json={"thoughts": "private-note", "tone": "invalid"})
    assert result.status_code == 422
    assert result.json()["code"] == "invalid_input"
    assert "private-note" not in result.text
    assert (
        client.post(
            "/api/generate", content="{", headers={"Content-Type": "application/json"}
        ).status_code
        == 422
    )
    assert client.post("/api/generate", content="plain text").status_code == 415


def test_limits_utf8_bytes_and_chunked_bodies(make_client):
    client = make_client(max_body_bytes=1024)
    assert client.post("/api/generate", json={"thoughts": "😀" * 300}).status_code == 413
    assert (
        client.post(
            "/api/generate",
            content=iter([b"x" * 700, b"y" * 700]),
            headers={"Content-Type": "application/json"},
        ).status_code
        == 413
    )
    assert client.post("/api/generate", json={"thoughts": "hello"}).status_code == 200


def test_rejects_cross_origin_and_spoofed_headers_cannot_evade_rate_limit(make_client):
    client = make_client(rate_limit_requests=2)
    assert (
        client.post(
            "/api/generate", json={"thoughts": "hi"}, headers={"Origin": "https://evil.example"}
        ).status_code
        == 403
    )
    for ip in ["1.2.3.4", "5.6.7.8"]:
        assert (
            client.post(
                "/api/generate", json={"thoughts": "hi"}, headers={"X-Forwarded-For": ip}
            ).status_code
            == 200
        )
    response = client.post(
        "/api/generate", json={"thoughts": "hi"}, headers={"X-Forwarded-For": "9.0.0.1"}
    )
    assert response.status_code == 429
    assert int(response.headers["Retry-After"]) >= 1


def test_wrong_password_attempts_are_also_limited(make_client):
    client = make_client(access_token="secret", rate_limit_requests=1)
    assert client.post("/api/generate", json={"thoughts": "hello"}).status_code == 401
    assert client.post("/api/generate", json={"thoughts": "hello"}).status_code == 429


def test_security_headers_and_unknown_routes(make_client):
    client = make_client()
    response = client.get("/health")
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert "default-src 'self'" in response.headers["Content-Security-Policy"]
    assert response.headers["Cache-Control"] == "no-store"
    assert client.get("/missing").status_code == 404
    assert client.get("/api/missing").status_code == 404


def test_total_deadline_is_enforced(make_client):
    async def slow(request):
        await asyncio.sleep(0.1)
        return httpx.Response(200, json={})

    client = make_client(slow, request_timeout_seconds=0.01)
    result = client.post("/api/generate", json={"thoughts": "hello"})
    assert result.status_code == 504
    assert result.json()["code"] == "provider_timeout"


def test_provider_errors_are_safe_at_http_boundary(make_client):
    client = make_client(
        lambda request: httpx.Response(401, json={"error": {"message": "sensitive detail"}})
    )
    result = client.post("/api/generate", json={"thoughts": "secret-email"})
    assert result.status_code == 503
    assert "sensitive" not in result.text and "secret-email" not in result.text


@pytest.mark.parametrize(
    ("metadata", "status", "code"),
    [
        ({"stop_reason": "max_tokens"}, 502, "output_truncated"),
        ({"stop_reason": "model_context_window_exceeded"}, 502, "output_truncated"),
        ({"stop_reason": "refusal"}, 422, "provider_refusal"),
        ({"stop_reason": "server_timeout"}, 504, "provider_timeout"),
        ({"stop_reason": "pause_turn"}, 502, "provider_response"),
        ({"stop_reason": "tool_use"}, 502, "provider_response"),
        ({"stop_reason": "stop_sequence"}, 502, "provider_response"),
        ({"stop_reason": "schema_enforcement_failed"}, 502, "provider_response"),
        ({"stop_reason": "unknown_private_reason"}, 502, "provider_response"),
        ({"stop_reason": None}, 502, "provider_response"),
        ({"stop_reason": ["end_turn"]}, 502, "provider_response"),
        ({}, 502, "provider_response"),
    ],
)
def test_incomplete_turn_never_returns_a_partial_draft_or_retries(
    make_client, metadata, status, code
):
    calls = 0

    def provider(request):
        nonlocal calls
        calls += 1
        return httpx.Response(
            200,
            json={
                "content": [{"type": "text", "text": "Private fragment: send $200 to"}],
                **metadata,
            },
        )

    result = make_client(provider).post("/api/generate", json={"thoughts": "Private notes $100"})
    assert result.status_code == status
    assert set(result.json()) == {"error", "code"}
    assert result.json()["code"] == code
    assert "private" not in result.text.lower()
    assert calls == 1


async def test_concurrency_limit_rejects_excess_calls_and_releases_slot():
    started = asyncio.Event()
    release = asyncio.Event()

    async def provider(request):
        started.set()
        await release.wait()
        return httpx.Response(
            200,
            json={
                "content": [{"type": "text", "text": "Hello"}],
                "stop_reason": "end_turn",
            },
        )

    app = create_app(
        Settings(_env_file=None, anthropic_api_key="test", max_concurrent_requests=1),
        transport=httpx.MockTransport(provider),
    )
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            first = asyncio.create_task(client.post("/api/generate", json={"thoughts": "First"}))
            await asyncio.wait_for(started.wait(), timeout=1)
            second = await client.post("/api/generate", json={"thoughts": "Second"})
            assert second.status_code == 503
            assert second.json()["code"] == "server_busy"
            release.set()
            assert (await first).status_code == 200
            assert (
                await client.post("/api/generate", json={"thoughts": "Third"})
            ).status_code == 200


def test_malformed_provider_unicode_returns_safe_gateway_error():
    response = httpx.Response(
        200,
        content=b'{"content":[{"type":"text","text":"\\ud800"}],"stop_reason":"end_turn"}',
    )
    app = create_app(
        Settings(_env_file=None, anthropic_api_key="fake-only"),
        transport=httpx.MockTransport(lambda request: response),
    )
    with TestClient(app, raise_server_exceptions=False) as client:
        result = client.post("/api/generate", json={"thoughts": "Thank Sam"})
    assert result.status_code == 502
    assert result.json()["code"] == "provider_response"


def test_generated_draft_reports_changed_details_without_another_provider_call(make_client):
    calls = []

    def provider(request):
        calls.append(request)
        return httpx.Response(
            200,
            json={
                "content": [{"type": "text", "text": "Budget $3,000 due March 18."}],
                "stop_reason": "end_turn",
            },
        )

    client = make_client(provider)
    response = client.post(
        "/api/generate", json={"thoughts": "Budget $2,500 due March 15. Private note."}
    )
    assert response.json() == {
        "text": "Budget $3,000 due March 18.",
        "warnings": [
            {"kind": "amount", "missing": ["$2,500"], "added": ["$3,000"]},
            {"kind": "date", "missing": ["March 15"], "added": ["March 18"]},
        ],
    }
    assert len(calls) == 1


def test_reply_context_can_support_a_detail_but_is_not_a_required_fact(make_client):
    def provider(request):
        return httpx.Response(
            200,
            json={
                "content": [{"type": "text", "text": "Yes, 3:00 PM works. Cost: $80."}],
                "stop_reason": "end_turn",
            },
        )

    client = make_client(provider)
    result = client.post(
        "/api/generate",
        json={"thoughts": "Confirm. Quote $90", "context": "15:00 or 16:00? $80?"},
    )
    assert result.json()["warnings"] == [{"kind": "amount", "missing": ["$90"], "added": []}]
    legacy = client.post("/api/generate", json={"prompt": "Reply yes"})
    assert legacy.json() == {"text": "Yes, 3:00 PM works. Cost: $80."}


@pytest.mark.parametrize(
    ("locale", "source", "result", "old", "new"),
    [
        ("en-US", "Budget $250", "Budget $500", "$250", "$500"),
        ("es-ES", "Presupuesto 250 €", "Presupuesto 500 €", "250 €", "500 €"),
    ],
)
def test_refine_checks_facts_and_calls_provider_once(make_client, locale, source, result, old, new):
    calls = []

    def provider(request):
        calls.append(json.loads(request.content))
        return httpx.Response(
            200, json={"content": [{"type": "text", "text": result}], "stop_reason": "end_turn"}
        )

    client = make_client(provider, access_token="test-secret")
    payload = {"action": "refine", "draft": source, "style": "warmer", "locale": locale}
    assert client.post("/api/generate", json=payload).status_code == 401
    headers = {"X-Access-Token": "test-secret"}
    response = client.post("/api/generate", json=payload, headers=headers)
    assert response.status_code == 200
    assert response.json() == {
        "text": result,
        "warnings": [{"kind": "amount", "missing": [old], "added": [new]}],
    }
    assert len(calls) == 1
    assert source in calls[0]["messages"][0]["content"]
    assert "test-secret" not in str(calls)
    config = client.get("/api/config").json()
    assert config["max_draft_length"] == 10000
    assert config["max_instruction_length"] == 500


@pytest.mark.parametrize(
    ("stop", "status", "code"),
    [
        ("refusal", 422, "provider_refusal"),
        ("max_tokens", 502, "output_truncated"),
    ],
)
def test_refine_reuses_provider_errors_and_rejects_mixed_requests(make_client, stop, status, code):
    calls = []

    def provider(request):
        calls.append(request)
        return httpx.Response(
            200, json={"content": [{"type": "text", "text": "partial"}], "stop_reason": stop}
        )

    client = make_client(provider)
    payload = {"action": "refine", "draft": "Private edit", "style": "grammar"}
    for mixed in [{"prompt": "legacy"}, {"thoughts": "notes"}, {"instruction": "custom"}]:
        response = client.post("/api/generate", json=payload | mixed)
        assert response.status_code == 422 and response.json()["code"] == "invalid_input"
        assert "Private edit" not in response.text
    response = client.post("/api/generate", json=payload)
    assert response.status_code == status
    assert response.json()["code"] == code
    assert "partial" not in response.text
    assert len(calls) == 1
