from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    projectra_env: str = "development"
    projectra_api_url: str = "http://localhost:8000"
    projectra_web_url: str = "http://localhost:3000"

    database_url: str = "sqlite+aiosqlite:///./projectra_dev.db"
    database_sync_url: str = "sqlite:///./projectra_dev.db"
    sql_echo: bool = False

    redis_url: str = "redis://localhost:6379/0"

    jwt_secret: str = "dev-only-change-in-production-32bytes-minimum"
    jwt_algorithm: str = "HS256"
    access_token_ttl_minutes: int = 60
    device_token_ttl_minutes: int = 120
    encryption_master_key: str = ""

    supabase_url: str = ""
    supabase_jwt_secret: str = ""

    github_app_id: str = ""
    github_app_slug: str = "projectra-local"
    github_app_private_key_pem: str = ""
    github_webhook_secret: str = "dev-webhook-secret"

    openai_api_key: str = ""
    gemini_api_key: str = ""
    ai_default_model: str = "gpt-4o-mini"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
