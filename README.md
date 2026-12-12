# Event Ticket Booking System

Incubyte TDD Kata. The project provides a FastAPI liveness endpoint,
separate local PostgreSQL services, and a migrated user, event, and booking schema.

## Prerequisites

Python 3.12, uv, and Docker with the Compose plugin.

## Run locally

From the repository root:

```sh
cp -n .env.example .env
docker compose up -d --wait
cd backend
uv sync --locked --python 3.12
uv run alembic upgrade head
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In another terminal, run `curl --fail --silent --show-error http://127.0.0.1:8000/health`.
Expect HTTP 200 and `{"status":"ok"}`. This checks application liveness independently
of PostgreSQL.

Development PostgreSQL listens on localhost port 55432, and test PostgreSQL
listens on localhost port 55433. Each has its own database, credentials, and volume. If a host port is in use,
change `POSTGRES_PORT` or `TEST_POSTGRES_PORT` and the corresponding URL in
`.env`.
The backend reads `DATABASE_URL` and `TEST_DATABASE_URL` from the root `.env`,
with process environment variables taking precedence. The health test needs
neither database. Database tests require the dedicated local `tickets_test`
database and role. They migrate a uniquely named schema per test run, isolate
each test in a rollback transaction, and drop only the schema they created.
The example values are disposable local defaults. Keep real credentials in
the environment or ignored `.env` files.

From the repository root, inspect both databases with `docker compose ps`.
To stop the services while keeping their data, run `docker compose stop`.

## Tests and lint

From `backend/`:

```sh
uv run --locked pytest --cov=app --cov-report=term-missing
uv run --locked ruff check .
uv run --locked ruff format --check .
```

`uv run alembic current` reports the development database's revision.
`uv run alembic check` compares the migrated schema with ORM metadata.
`docs/` is reserved for screenshots and supporting documentation.

## My AI Usage

ChatGPT contributed to the assessment requirements review and stage planning.
Codex implemented the Stage 1 foundation, ran verification, and recorded the
health endpoint's failing and passing steps in Git. Codex also implemented
and tested the Stage 2 models, migrations, and PostgreSQL test isolation. Using AI accelerated
setup and review while the observed test runs established the endpoint behavior.
The `prompts/` directory is reserved for complete original AI conversation histories.
