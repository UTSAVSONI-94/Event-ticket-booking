# Event Ticket Booking System

Incubyte TDD Kata. The project provides a FastAPI liveness endpoint,
authentication, separate local PostgreSQL services, and a migrated user, event,
and booking schema.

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

## Authentication

Set a randomly generated `JWT_SECRET` of at least 32 bytes in the process
environment or the ignored root `.env`. For a new local setup, run this once
from the repository root to append a key without printing it:

```sh
python3.12 -c 'import secrets; print("\nJWT_SECRET=" + secrets.token_urlsafe(48))' >> .env
```

- `POST /api/auth/register` accepts JSON with `name`, `email`, and `password`.
  Passwords must contain 12–128 characters. Successful registration returns
  HTTP 201 and a regular-user profile.
- `POST /api/auth/login` accepts JSON with `email` and `password`. It returns
  an access token, `token_type: "bearer"`, and the user profile. Access tokens
  expire in 30 minutes. Send them as `Authorization: Bearer <access_token>`.
- Authorization dependencies load the current role from PostgreSQL. Missing
  or invalid authentication returns 401, and a non-admin receives 403 on
  admin-only routes.

To create an administrator after applying migrations, run from `backend/`:

```sh
uv run python -m app.cli.create_admin --name "Local Admin" --email admin@example.com
```

Enter and confirm the password at the hidden terminal prompts. The CLI uses
the configured `DATABASE_URL` and rejects an email already registered. An
existing regular account retains its role.

## Evently frontend

Evently uses Node.js 20.19+ or 22.12+ and npm. From the repository root:

```sh
cd frontend
npm ci
cp -n .env.example .env
npm run dev
```

Open `http://localhost:5173`. `VITE_API_BASE_URL` configures the shared Axios
client. The default local API is `http://127.0.0.1:8000`. Start the backend
and PostgreSQL before registering or signing in. After sign-in, the dashboard
loads upcoming events from FastAPI. Apply Filters searches the full server
catalogue, and Clear Filters reloads upcoming events. Date-only filters use
UTC, while event cards display the viewer's local time and timezone.

The booking dialog estimates prices from the catalogue in exact cents. The
server confirms ticket count and total price, and the dashboard refreshes
availability after success or a conflict. My bookings shows the authenticated
user's full history and the total stored when each booking was made. An
upcoming confirmed booking can be cancelled after confirmation. Cancelled
bookings remain in history, and discovery fetches current seat availability
when revisited.

Admins can create, edit, delete, and add seats from Manage events. Date and
time inputs use the browser's local timezone and submit a UTC timestamp.
An ambiguous local time when clocks move back uses the earlier occurrence.
Submitting an unchanged event start preserves the original timestamp.
Inventory increases go through Add seats, and events with booking history
cannot be deleted.

Evently stores only the access token in tab-scoped `sessionStorage`. This
keeps the session through a reload while limiting persistence. JavaScript
running on the origin can read the token, so an XSS vulnerability could
expose it. User profile and role are kept in memory and reloaded from
`GET /api/auth/me` after a refresh. The backend is authoritative for roles
and permissions. Sign-out removes the local token. An issued token is valid
until it expires on the server.

Run the frontend checks from `frontend/`:

```sh
npm test
npm run lint
npm run format:check
npm run build
```

## Full-stack integration

See [the full-stack integration checks](docs/integration.md) for the isolated
Playwright runner, restart verification, and manual browser procedures.

## Frontend API contract

See [the API contract](docs/api-contract.md) for the request and response
fields, authorization, and error formats. The API serves its generated schema
at `/openapi.json`. Set `CORS_ALLOWED_ORIGINS` in the root `.env` to a JSON array
of frontend origins. If unset or empty, browsers may use the API from the
same origin only.

## Event management

Use a bearer token on all event routes. Admins create events with
`POST /api/events`. Supply `event_code`, `name`, `venue`, `category`,
`event_datetime` with an explicit timezone offset, `ticket_price` with up
to two decimal places, and a non-negative integer `seats_available`. Event
codes can contain up to 128 characters.
Prices are serialized as decimal strings. `GET /api/events` returns upcoming
events in date and ID order, including sold-out events.

`PUT /api/events/{id}` is an admin-only full replacement of the six detail
fields. Supply all six fields each time, including the event code. You can
keep the event's existing code. Omit `seats_available` from PUT. The
server rejects it with 422 and preserves remaining inventory and historical
booking prices.

`DELETE /api/events/{id}` is admin-only. It returns 204 on success, 404
for a missing event, and 409 if the event has any booking history, including
cancelled bookings.

`POST /api/events/{id}/add-seats` is admin-only. Send `{"seats": 50}` with a
positive JSON integer. The server locks the event row, increments remaining
inventory in one transaction, and returns the updated event. An increase
that would put available seats plus confirmed tickets above the PostgreSQL
integer limit returns 409. This leaves room to restore confirmed tickets when
their bookings are cancelled.

## Search events

`GET /api/events/search` requires a bearer token. Omitting all filters returns
the same upcoming events as the dashboard, including sold-out events. Results
are ordered by event datetime and then ID. No matches returns an empty array.

- `name` and `venue` match case-insensitive substrings. Characters such as
  `%` and `_` are literal. `category` matches the entire category
  case-insensitively. Blank text filters are ignored.
- `start_date` and `end_date` accept `YYYY-MM-DD` dates or ISO 8601 timestamps
  with an explicit offset. A date-only start includes UTC midnight. A date-only
  end includes the entire UTC day through 23:59:59.999999. Timestamps are
  converted to UTC and both exact bounds are inclusive. An event must still
  be upcoming to appear in the results.
- `min_price` and `max_price` are inclusive, non-negative decimal bounds.
  Filters combine with AND. Malformed bounds and reversed ranges return 422.

For example, `GET /api/events/search?name=jazz&category=music&max_price=25.00`
finds upcoming music events whose name contains “jazz” and costs at most 25.00.

## Book tickets

`POST /api/events/{id}/book` requires a bearer token. Send `{"tickets": 2}`
with a positive JSON integer. The booking belongs to the signed-in user.
A successful request returns 201 with the booking ID, user ID, event ID,
ticket count, total price as a decimal string, UTC booking time, and
`confirmed` status.

Malformed requests return 422 and unknown events return 404. A request
returns 409 if the event has started or there are too few seats. The service
locks the event row before checking inventory and the start time. It uses
the same lock as add-seats and commits the booking and inventory together.
The stored total uses the ticket price at booking time.

## Booking history and cancellation

`GET /api/bookings/me` requires a bearer token and returns the signed-in
user's confirmed and cancelled bookings, newest first by booking time and
then by ID. Each booking includes its historical total and an `event`
object with the event's current name, code, venue, category, and start time.

`POST /api/bookings/{id}/cancel` requires the original booker's bearer token
and accepts no request body. Success returns the updated booking with status
`cancelled`, preserving its total and booking time. The event is locked
before the booking. Cancellation and seat restoration commit together.

A missing booking returns 404. A different user, including an admin, receives
403. An already cancelled booking or an event at or after its start time
returns 409. If existing inventory data leaves too little integer capacity
to restore the seats, cancellation returns 409 and keeps the booking confirmed.

## Tests and lint

From `backend/`:

```sh
uv run --locked pytest --cov=app --cov-branch --cov-report=term-missing
uv run --locked ruff check .
uv run --locked ruff format --check .
```

`uv run alembic current` reports the development database's revision.
`uv run alembic check` compares the migrated schema with ORM metadata.
`docs/` is reserved for screenshots and supporting documentation.

## Assessment traceability

The [requirement traceability and quality audit](docs/requirement-traceability.md)
maps the assessment requirements to implementation, tests and submission status.

## My AI Usage

ChatGPT contributed to the assessment requirements review and stage planning.
Codex implemented the Stage 1 foundation, ran verification, and recorded the
health endpoint's failing and passing steps in Git. Codex also implemented
and tested the PostgreSQL models, migrations, isolated tests, authentication,
protected event management, event search, ticket booking, booking history,
transactional cancellation, backend contract verification, and the Evently
frontend foundation, authentication, event discovery, booking, cancellation, admin event management, and full-stack verification. ImageGen provided the discovery page's concert photograph.
Using AI accelerated setup and review while the observed test runs established
the endpoint behavior.
The `prompts/` directory is reserved for complete original AI conversation histories.
