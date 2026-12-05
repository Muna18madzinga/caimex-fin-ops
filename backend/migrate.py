from sqlalchemy import inspect

from . import models
from .database import Base, engine


def migrate() -> None:
    try:
        from . import governance  # noqa: F401
    except ImportError as exc:
        if exc.name not in {"backend", "backend.governance"}:
            raise
    Base.metadata.create_all(engine)


def is_ready() -> bool:
    inspector = inspect(engine)
    return all(inspector.has_table(name) for name in Base.metadata.tables)


if __name__ == "__main__":
    migrate()
    print("Database schema is ready")
