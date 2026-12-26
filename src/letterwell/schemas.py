"""The public generation contract; field limits count Unicode characters."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Tone = Literal["professional", "warm", "concise", "formal", "casual", "persuasive"]
Locale = Literal["en-US", "es-ES"]


class GenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    thoughts: str | None = Field(default=None, min_length=1, max_length=5000)
    tone: Tone = "professional"
    context: str = Field(default="", max_length=10000)
    locale: Locale = "en-US"
    prompt: str | None = Field(default=None, min_length=1, max_length=50000)

    @model_validator(mode="after")
    def require_one_input(self) -> "GenerateRequest":
        if self.prompt is not None:
            if self.model_fields_set - {"prompt"}:
                raise ValueError("Use either prompt alone or structured email fields")
        elif self.thoughts is None:
            raise ValueError("Thoughts are required")
        return self


FactKind = Literal["amount", "date", "time", "percent", "email", "url", "phone"]


class FactWarning(BaseModel):
    kind: FactKind
    missing: list[str]
    added: list[str]


class GenerateResponse(BaseModel):
    text: str
    warnings: list[FactWarning] = Field(default_factory=list)
