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


MAX_DRAFT_LENGTH = 10000
MAX_INSTRUCTION_LENGTH = 500
RefineStyle = Literal["shorter", "warmer", "formal", "natural", "grammar", "custom"]


class RefineRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["refine"]
    draft: str = Field(min_length=1, max_length=MAX_DRAFT_LENGTH)
    style: RefineStyle
    locale: Locale = "en-US"
    instruction: str | None = Field(default=None, min_length=1, max_length=MAX_INSTRUCTION_LENGTH)

    @model_validator(mode="after")
    def check_content(self) -> "RefineRequest":
        # Check whitespace without changing the text used for comparison.
        if not self.draft.strip():
            raise ValueError("A draft is required")
        if self.style == "custom":
            if not self.instruction or not self.instruction.strip():
                raise ValueError("A custom edit needs an instruction")
        elif "instruction" in self.model_fields_set:
            raise ValueError("Preset edits cannot include instructions")
        return self


FactKind = Literal["amount", "date", "time", "percent", "email", "url", "phone"]


class FactWarning(BaseModel):
    kind: FactKind
    missing: list[str]
    added: list[str]


class GenerateResponse(BaseModel):
    text: str
    warnings: list[FactWarning] = Field(default_factory=list)
