from functools import lru_cache
from pathlib import Path

from pydantic import AnyHttpUrl, Field, SecretStr, TypeAdapter, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class CorsSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    cors_allowed_origins: list[str] = Field(default_factory=list)

    @field_validator("cors_allowed_origins")
    @classmethod
    def validate_origins(cls, origins: list[str]) -> list[str]:
        validated = []
        for origin in origins:
            url = TypeAdapter(AnyHttpUrl).validate_python(origin)
            if (
                "*" in origin
                or url.username is not None
                or url.password is not None
                or url.path not in ("", "/", None)
                or url.query is not None
                or url.fragment is not None
            ):
                raise ValueError(
                    "CORS origins must be explicit HTTP or HTTPS origins without a path."
                )
            validated.append(str(url).removesuffix("/"))
        return validated


class Settings(CorsSettings):
    database_url: SecretStr
    test_database_url: SecretStr | None = None
    jwt_secret: SecretStr | None = None


@lru_cache
def get_settings() -> Settings:
    return Settings()
