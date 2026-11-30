from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BIBLIOTECA_", env_file=ROOT / ".env")

    sql_host: Literal["localhost", "127.0.0.1"] = "localhost"
    sql_database: Literal["Biblioteca_UNPRG_Dev"] = "Biblioteca_UNPRG_Dev"
    sql_driver: Literal["ODBC Driver 17 for SQL Server", "ODBC Driver 18 for SQL Server"] = (
        "ODBC Driver 17 for SQL Server"
    )
    frontend_origin: str = "http://localhost:5173"
    secure_cookies: bool = False
    local_mail: bool = True
    reservation_hours: int = Field(default=24, ge=1)
    max_renewals: int = Field(default=1, ge=0)


@lru_cache
def settings() -> Settings:
    return Settings()
