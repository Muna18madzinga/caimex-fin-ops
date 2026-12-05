.PHONY: install seed run test lint format check docker-up docker-down web-install web-dev web-check

# --- Backend (Python / FastAPI) ---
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
	ruff format --check app tests scripts

format:
	ruff check --fix app tests scripts
	ruff format app tests scripts

check: lint test

docker-up:
	docker compose up --build

docker-down:
	docker compose down

# --- Web app (React / Node) ---
web-install:
	npm ci

web-dev:
	npm run dev

web-check:
	npm run typecheck && npm run lint && npm test && npm run build
