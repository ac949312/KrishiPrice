"""
Application configuration — environment-driven for both local MySQL and Render deployment.
"""

from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── Application ──────────────────────────────────────────────
    APP_NAME: str = "KrishiPrice"
    APP_VERSION: str = "2.0.0"
    DEBUG: bool = False
    API_PREFIX: str = "/api"
    AUTO_SEED: bool = True

    # ── Database (MySQL default) ─────────────────────────────────
    DATABASE_URL: str = "mysql+pymysql://krishiprice:krishiprice123@127.0.0.1:3306/krishiprice?charset=utf8mb4"

    # ── JWT / Auth ───────────────────────────────────────────────
    JWT_SECRET: str = "change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours

    # ── CORS ─────────────────────────────────────────────────────
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def cors_origin_list(self) -> List[str]:
        origins = [o.strip().rstrip("/") for o in self.CORS_ORIGINS.split(",") if o.strip()]
        for local_origin in ("http://localhost:5173", "http://127.0.0.1:5173"):
            if local_origin not in origins:
                origins.append(local_origin)
        return origins

    # ── Data source metadata ─────────────────────────────────────
    DATA_SOURCE: str = "AGMARKNET (data.gov.in)"
    DATA_LICENSE: str = "Open Government License, India"
    DATA_LAST_UPDATED: str = "2025-06-30"


@lru_cache
def get_settings() -> Settings:
    return Settings()
