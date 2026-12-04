.PHONY: install seed run test lint check docker-up docker-down

install:
	python -m pip install -e ".[dev]"

seed:
	python -m scripts.seed_demo

run:
	uvicorn app.main:app --reload

test:
	pytest -q

lint:
	ruff check app tests scripts

check: lint test

docker-up:
	docker compose up --build

docker-down:
	docker compose down
