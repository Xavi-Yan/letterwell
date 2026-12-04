"""ASGI protections run before JSON parsing, without trusting HTTP forwarding headers."""

import secrets

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from letterwell.config import Settings
from letterwell.limits import SlidingWindowLimiter

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; "
        "connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; "
        "frame-ancestors 'none'; form-action 'self'"
    ),
}


class ProtectionsMiddleware:
    def __init__(self, app: ASGIApp, settings: Settings):
        self.app = app
        self.settings = settings
        self.limiter = SlidingWindowLimiter(
            settings.rate_limit_requests,
            settings.rate_limit_window_seconds,
            settings.rate_limit_max_clients,
        )

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def secured_send(message):
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message).update(SECURITY_HEADERS)
            await send(message)

        async def reject(status, error, code, headers=None):
            await JSONResponse({"error": error, "code": code}, status_code=status, headers=headers)(
                scope, receive, secured_send
            )

        if scope["path"] != "/api/generate" or scope["method"] != "POST":
            await self.app(scope, receive, secured_send)
            return

        headers = Headers(scope=scope)
        origin = headers.get("origin")
        if origin and origin != f"{scope['scheme']}://{headers.get('host', '')}":
            await reject(403, "Cross-origin requests are not allowed.", "origin_forbidden")
            return
        # Uvicorn sets scope.client from forwarding headers only for trusted peers.
        client_ip = scope["client"][0] if scope.get("client") else "unknown"
        retry = self.limiter.check(client_ip)
        if retry:
            await reject(
                429,
                "Too many requests. Please try again later.",
                "rate_limit",
                {"Retry-After": str(retry)},
            )
            return
        token = self.settings.access_token.get_secret_value()
        if token and not secrets.compare_digest(
            token.encode(), headers.get("x-access-token", "").encode()
        ):
            await reject(401, "Enter the correct access password.", "unauthorized")
            return
        if headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
            await reject(415, "Send a JSON request body.", "unsupported_media_type")
            return
        try:
            length = int(headers.get("content-length", "0"))
            if length < 0:
                raise ValueError
        except ValueError:
            await reject(400, "Invalid Content-Length header.", "invalid_request")
            return
        if length > self.settings.max_body_bytes:
            await reject(413, "The request is too large.", "body_too_large")
            return
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body.extend(message.get("body", b""))
            if len(body) > self.settings.max_body_bytes:
                await reject(413, "The request is too large.", "body_too_large")
                return
            if not message.get("more_body", False):
                break
        delivered = False

        async def buffered_receive():
            nonlocal delivered
            if not delivered:
                delivered = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        await self.app(scope, buffered_receive, secured_send)
