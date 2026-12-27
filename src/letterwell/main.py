"""Application composition and HTTP routes."""

import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from letterwell import __version__
from letterwell.config import Settings
from letterwell.middleware import ProtectionsMiddleware
from letterwell.prompts import build_prompt, build_refinement_prompt
from letterwell.provider import ProviderError, generate
from letterwell.schemas import (
    MAX_DRAFT_LENGTH,
    MAX_INSTRUCTION_LENGTH,
    GenerateRequest,
    GenerateResponse,
    RefineRequest,
)
from letterwell.verification import compare_facts

PACKAGE = Path(__file__).resolve().parent


def create_app(
    settings: Settings | None = None, *, transport: httpx.AsyncBaseTransport | None = None
) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with httpx.AsyncClient(
            transport=transport,
            follow_redirects=False,
            limits=httpx.Limits(max_connections=settings.max_concurrent_requests),
        ) as client:
            app.state.client = client
            app.state.capacity = asyncio.Semaphore(settings.max_concurrent_requests)
            yield

    app = FastAPI(
        title="Letterwell",
        version=__version__,
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )
    app.add_middleware(ProtectionsMiddleware, settings=settings)
    templates = Jinja2Templates(directory=PACKAGE / "templates")
    # Static directory is created with the UI; package installs include its assets.
    app.mount("/static", StaticFiles(directory=PACKAGE / "static", check_dir=False), name="static")

    @app.exception_handler(RequestValidationError)
    async def invalid_input(request: Request, exc: RequestValidationError):
        return JSONResponse(
            {
                "error": "Check your notes, tone, language, and input lengths.",
                "code": "invalid_input",
            },
            status_code=422,
        )

    @app.exception_handler(ProviderError)
    async def provider_error(request: Request, exc: ProviderError):
        headers = {"Retry-After": "30"} if exc.status == 429 else None
        return JSONResponse(
            {"error": str(exc), "code": exc.code}, status_code=exc.status, headers=headers
        )

    @app.get("/")
    async def index(request: Request):
        return templates.TemplateResponse(request=request, name="index.html")

    @app.get("/health")
    async def health():
        return {"status": "ok", "name": "Letterwell", "version": __version__}

    @app.get("/ready")
    async def ready():
        return JSONResponse(
            {"status": "ready" if settings.configured else "not_configured"},
            status_code=200 if settings.configured else 503,
        )

    @app.get("/api/config")
    async def client_config():
        return {
            "requires_access_token": bool(settings.access_token.get_secret_value()),
            "max_thoughts_length": 5000,
            "max_context_length": 10000,
            "max_draft_length": MAX_DRAFT_LENGTH,
            "max_instruction_length": MAX_INSTRUCTION_LENGTH,
            "request_timeout_seconds": settings.request_timeout_seconds,
        }

    @app.post(
        "/api/generate", response_model=GenerateResponse, response_model_exclude_defaults=True
    )
    async def generate_email(payload: GenerateRequest | RefineRequest, request: Request):
        if not settings.configured:
            return JSONResponse(
                {
                    "error": "The host must configure ANTHROPIC_API_KEY on the server.",
                    "code": "not_configured",
                },
                status_code=503,
            )
        capacity = request.app.state.capacity
        if capacity.locked():
            return JSONResponse(
                {
                    "error": "All writing slots are busy. Please try again shortly.",
                    "code": "server_busy",
                },
                status_code=503,
                headers={"Retry-After": "5"},
            )
        if isinstance(payload, RefineRequest):
            prompt = build_refinement_prompt(payload)
            source, context = payload.draft, ""
        else:
            prompt = build_prompt(payload)
            source, context = payload.thoughts, payload.context
        async with capacity:
            text = await generate(request.app.state.client, settings, prompt)
        if source is None:  # Legacy prompts may contain arbitrary instructions.
            return GenerateResponse(text=text)
        warnings = compare_facts(source, context, text, payload.locale)
        return GenerateResponse(text=text, warnings=warnings)

    return app
