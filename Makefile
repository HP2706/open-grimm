.PHONY: install build replay live check export
PORT ?= 3030
install:
	uv sync --frozen
	npm --prefix web ci
build:
	npm --prefix web run build
replay: build
	GRIMM_LIVE=0 uv run --frozen uvicorn grimm.api:app --host 127.0.0.1 --port $(PORT)
live: build
	GRIMM_LIVE=1 uv run --frozen uvicorn grimm.api:app --host 127.0.0.1 --port $(PORT)
check:
	uv run --frozen ruff check grimm tests
	uv run --frozen ruff format --check grimm tests
	uv run --frozen python -m pytest -q
export:
	npm --prefix web run export
