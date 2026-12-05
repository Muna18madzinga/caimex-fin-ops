from functools import lru_cache
import gzip
import json
from pathlib import Path

from sqlalchemy import insert, select

from .database import SessionLocal
from .models import Usage


@lru_cache(maxsize=1)
def load_fixture() -> dict:
    with gzip.open(Path(__file__).with_name("demo.json.gz"), "rt", encoding="utf-8") as fixture:
        return json.load(fixture)


def seed() -> int:
    rows = load_fixture()["usage"]
    with SessionLocal.begin() as db:
        existing = set(db.scalars(select(Usage.id)))
        missing = [{**row, "synthetic": True} for row in rows if row["id"] not in existing]
        if missing:
            db.execute(insert(Usage), missing)
    return len(missing)


if __name__ == "__main__":
    print(f"Added {seed()} synthetic usage records")
