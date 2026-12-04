"""Private deployment configuration. Environment variables override .env."""

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore", hide_input_in_errors=True
    )

    anthropic_api_key: SecretStr = SecretStr("")
    anthropic_model: str = Field(default="claude-sonnet-5-5", min_length=1)
    access_token: SecretStr = SecretStr("")
    host: str = "127.0.0.1"
    port: int = Field(default=8000, ge=1, le=65535)
    trusted_proxy_ips: str = ""
    request_timeout_seconds: float = Field(default=60, gt=0, le=180)
    max_concurrent_requests: int = Field(default=4, ge=1, le=100)
    max_output_tokens: int = Field(default=2000, ge=100, le=8000)
    rate_limit_requests: int = Field(default=20, ge=1, le=10000)
    rate_limit_window_seconds: int = Field(default=60, ge=1, le=3600)
    rate_limit_max_clients: int = Field(default=10000, ge=1, le=100000)
    max_body_bytes: int = Field(default=128000, ge=1024, le=1000000)

    @field_validator("access_token")
    @classmethod
    def browser_compatible_token(cls, value: SecretStr) -> SecretStr:
        token = value.get_secret_value()
        if len(token) > 256 or any(not 33 <= ord(char) <= 126 for char in token):
            raise ValueError(
                "ACCESS_TOKEN must be empty or 1–256 visible ASCII characters without whitespace"
            )
        return value

    @field_validator("anthropic_model")
    @classmethod
    def nonblank_model(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("ANTHROPIC_MODEL cannot be blank")
        return value.strip()

    @property
    def configured(self) -> bool:
        key = self.anthropic_api_key.get_secret_value().strip()
        return bool(key) and key not in {"your_api_key_here", "replace-me", "sk-ant-your-key"}
