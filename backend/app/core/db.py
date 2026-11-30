from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.engine import URL
from sqlalchemy.orm import Session

from app.core.config import settings


def database_url(database: str | None = None) -> URL:
    config = settings()
    return URL.create(
        "mssql+pyodbc",
        host=config.sql_host,
        database=database or config.sql_database,
        query={"driver": config.sql_driver, "TrustServerCertificate": "yes"},
    )


engine = create_engine(database_url(), pool_pre_ping=True)


def db_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session
