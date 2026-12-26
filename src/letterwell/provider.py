"""Anthropic Messages boundary. Never expose provider errors or retry paid requests."""

import asyncio
import logging

import httpx

from letterwell.config import Settings
from letterwell.prompts import SYSTEM_PROMPT

logger = logging.getLogger(__name__)


class ProviderError(Exception):
    def __init__(self, message: str, status: int, code: str):
        super().__init__(message)
        self.status = status
        self.code = code


def _require_completed_turn(reason: object) -> None:
    # Letterwell makes one request without tools or custom stop sequences.
    # Nonempty text alone can be a fragment of an unfinished turn.
    if reason == "end_turn":
        return
    if reason in ("max_tokens", "model_context_window_exceeded"):
        raise ProviderError(
            "The draft was cut short. Shorten your notes or original email and try again.",
            502,
            "output_truncated",
        )
    if reason == "refusal":
        raise ProviderError(
            "The writing service declined this request. Please revise your notes.",
            422,
            "provider_refusal",
        )
    if reason == "server_timeout":
        raise ProviderError(
            "The writing service timed out. Please try again.", 504, "provider_timeout"
        )
    raise ValueError("Missing or unsupported stop reason")


async def generate(client: httpx.AsyncClient, settings: Settings, prompt: str) -> str:
    try:
        # HTTPX's read timeout alone is an inactivity timeout, not a total deadline.
        async with asyncio.timeout(settings.request_timeout_seconds):
            response = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": settings.anthropic_api_key.get_secret_value().strip(),
                    "anthropic-version": "2023-06-01",
                },
                json={
                    "model": settings.anthropic_model,
                    "max_tokens": settings.max_output_tokens,
                    "system": SYSTEM_PROMPT,
                    "messages": [{"role": "user", "content": prompt}],
                },
                timeout=httpx.Timeout(settings.request_timeout_seconds, connect=10),
            )
    except (TimeoutError, httpx.TimeoutException) as exc:
        raise ProviderError(
            "The writing service timed out. Please try again.", 504, "provider_timeout"
        ) from exc
    except httpx.RequestError as exc:
        raise ProviderError(
            "Cannot reach the writing service. Please try again.", 502, "provider_unavailable"
        ) from exc

    status = response.status_code
    if status != 200:
        logger.warning("Anthropic request failed (HTTP %s)", status)
        if status in {401, 403}:
            raise ProviderError(
                "The server's API key was rejected. Ask the host to check configuration.",
                503,
                "provider_auth",
            )
        if status == 404:
            raise ProviderError(
                "The configured model is unavailable. Ask the host to check ANTHROPIC_MODEL.",
                503,
                "provider_model",
            )
        if status == 429:
            raise ProviderError(
                "The writing service is busy or its usage limit was reached. Try again later.",
                429,
                "provider_rate_limit",
            )
        raise ProviderError(
            "The writing service could not complete the request. Please try again later.",
            502,
            "provider_unavailable" if status >= 500 else "provider_request",
        )

    try:
        data = response.json()
        if not isinstance(data, dict) or not isinstance(data.get("content"), list):
            raise ValueError("Missing content blocks")
        _require_completed_turn(data.get("stop_reason"))
        pieces = []
        for block in data["content"]:
            if not isinstance(block, dict):
                raise ValueError("Invalid content block")
            if block.get("type") == "text":
                if not isinstance(block.get("text"), str):
                    raise ValueError("Invalid text")
                pieces.append(block["text"])
        text = "".join(pieces).strip()
        text.encode("utf-8")  # Reject invalid Unicode before HTTP response serialization.
        if not text:
            raise ValueError("Missing text")
        return text
    except (ValueError, TypeError) as exc:
        raise ProviderError(
            "The writing service returned an invalid response. Please try again.",
            502,
            "provider_response",
        ) from exc
