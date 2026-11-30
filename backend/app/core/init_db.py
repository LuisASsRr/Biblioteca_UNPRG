from sqlalchemy import create_engine

from app.core.config import settings
from app.core.db import database_url


def main():
    name = settings().sql_database
    engine = create_engine(
        database_url("master"),
        isolation_level="AUTOCOMMIT",
        connect_args={"timeout": 5},
    )
    with engine.connect() as connection:
        if connection.exec_driver_sql("SELECT DB_ID(?)", (name,)).scalar() is None:
            connection.exec_driver_sql(f"CREATE DATABASE [{name}]")
    print(f"Base de desarrollo disponible: {name}")


if __name__ == "__main__":
    main()
