from importlib.util import find_spec

from sqlalchemy import inspect

from . import models  # noqa: F401
from .database import Base, engine


def migrate() -> None:
    if find_spec("backend.governance") is not None:
        from . import governance  # noqa: F401
    Base.metadata.create_all(engine)


def is_ready() -> bool:
    inspector = inspect(engine)
    return all(inspector.has_table(name) for name in Base.metadata.tables)


if __name__ == "__main__":
    migrate()
    print("Database schema is ready")

