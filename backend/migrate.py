from importlib.util import find_spec
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from . import (
    auth,  # noqa: F401
    models,  # noqa: F401
)
from .database import DATABASE_URL, Base, engine

if find_spec("backend.governance") is not None:
    from . import governance  # noqa: F401


def migrate() -> None:
    config = Config()
    config.set_main_option("script_location", str(Path(__file__).with_name("alembic")))
    config.set_main_option("sqlalchemy.url", DATABASE_URL.replace("%", "%%"))
    command.upgrade(config, "head")


def is_ready() -> bool:
    inspector = inspect(engine)
    return all(inspector.has_table(name) for name in Base.metadata.tables)


if __name__ == "__main__":
    migrate()
    print("Database schema is ready")
