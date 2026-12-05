import gzip
import json
from functools import lru_cache
from pathlib import Path

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from .database import SessionLocal
from .models import Usage


@lru_cache(maxsize=1)
def load_fixture() -> dict:
    with gzip.open(Path(__file__).with_name("demo.json.gz"), "rt", encoding="utf-8") as fixture:
        return json.load(fixture)


def seed() -> int:
    from .pricing import price_tokens

    rows = load_fixture()["usage"]
    inserted = 0
    with SessionLocal.begin() as db:
        insert = pg_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
        for offset in range(0, len(rows), 100):
            batch = []
            for row in rows[offset : offset + 100]:
                costs = price_tokens(
                    row["model"],
                    row["inputTokens"],
                    row["cachedInputTokens"],
                    row["outputTokens"],
                    row["reasoningTokens"],
                )
                batch.append({**row, **costs, "synthetic": True})
            statement = insert(Usage).values(batch).on_conflict_do_nothing(index_elements=[Usage.id])
            inserted += db.execute(statement).rowcount
    return inserted


if __name__ == "__main__":
    print(f"Added {seed()} synthetic usage records")
