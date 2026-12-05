.DEFAULT_GOAL := help
.PHONY: help install backend web up down migrate seed test test-backend test-web lint format check e2e

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

install: ## Install Python and Node dependencies
	python -m pip install -r backend/requirements-dev.txt
	npm ci

backend: ## Run the API with auto-reload on :8000
	python -m backend.migrate
	uvicorn backend.main:app --reload --port 8000

web: ## Run the web app (:5173) and AI gateway (:8787)
	npm run dev

up: ## Start the full stack with Docker Compose
	docker compose up --build

down: ## Stop the Docker Compose stack
	docker compose down

migrate: ## Apply database migrations
	python -m backend.migrate

seed: ## Load the synthetic demo dataset
	python -m backend.seed

test-backend: ## Backend tests
	python -m pytest

test-web: ## Type check and unit tests for the web app
	npm run typecheck
	npm test

test: test-backend test-web ## All unit and API tests

lint: ## Lint Python and TypeScript
	ruff check backend
	ruff format --check backend
	npm run lint

format: ## Auto-format Python
	ruff check --fix backend
	ruff format backend

check: lint test ## Everything CI runs except browser tests
	npm run build

e2e: ## Browser tests against a running backend
	npm run e2e
