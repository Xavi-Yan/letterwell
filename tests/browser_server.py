"""Local browser-test fixture; never contacts a real provider or reads .env."""

import httpx
import uvicorn

from letterwell.config import Settings
from letterwell.main import create_app


def fake_provider(request):
    return httpx.Response(
        200,
        json={
            "id": "msg_browser_test",
            "type": "message",
            "role": "assistant",
            "content": [
                {"type": "text", "text": "Hello Sam,\n\nThanks for meeting with me.\n\nBest,\nAlex"}
            ],
            "stop_reason": "end_turn",
            "usage": {"input_tokens": 10, "output_tokens": 20},
        },
    )


app = create_app(
    Settings(
        _env_file=None,
        anthropic_api_key="fake-not-a-real-key",
        access_token="browser-test-password",
        rate_limit_requests=1000,
    ),
    transport=httpx.MockTransport(fake_provider),
)

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765, access_log=False)
