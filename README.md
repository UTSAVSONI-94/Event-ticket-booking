# Evently | Event Ticket Booking System

Evently is a full-stack event catalogue and ticket reservation app built for the
Incubyte TDD Kata. Users register, sign in, find upcoming events, reserve tickets
and manage their bookings. Administrators manage event details and inventory.
PostgreSQL persists users, events and booking history.

## Features

- JWT sign-in, Argon2 password hashing, and server-side user and admin authorization.
- Upcoming-event dashboard with sold-out events visible. Search by name, venue,
  category, date range and price range.
- Ticket booking with server-validated availability and a price fixed at booking time.
- Personal booking history and owner-only cancellation before the event starts.
- Admin forms to create, edit and delete events, and to add seats.
- Responsive layouts with keyboard-accessible controls and dialogs.

## Technology and architecture

| Layer | Stack |
|---|---|
| Frontend | React, TypeScript, React Router, Axios, HTML5, CSS3, Tailwind CSS, Vite |
| API | Python 3.12, FastAPI, Uvicorn, Pydantic v2 and Pydantic Settings |
| Persistence | PostgreSQL 18, synchronous SQLAlchemy 2, Psycopg 3, Alembic |
| Authentication | PyJWT and Argon2 |
| Testing and tooling | Pytest, HTTPX, coverage.py, Vitest, React Testing Library, Playwright, Ruff, ESLint, Prettier, Docker Compose |

The React pages call FastAPI through a shared Axios client. FastAPI routers and
dependencies validate input and resolve permissions. Service functions own
business rules and write transactions, with a synchronous database session
scoped to each request. Alembic manages the schema independently of app startup.

| Path | Responsibility |
|---|---|
| [backend/app](backend/app/) | API routers, settings, auth, schemas, services, database sessions and ORM models |
| [backend/alembic](backend/alembic/) | Versioned database migrations |
| [backend/tests](backend/tests/) | API and PostgreSQL integration tests |
| [frontend/src](frontend/src/) | Pages, reusable components, routing, auth, client and component tests |
| [frontend/e2e](frontend/e2e/) | Browser journeys and restart checks against the actual stack |

### Database schema

| Table | Key fields and constraints |
|---|---|
| `users` | Integer ID, name, unique normalized email, Argon2 password hash, role (`user` or `admin`), creation timestamp |
| `events` | Integer ID, unique event code, name, venue, category, start timestamp, ticket price (`NUMERIC(12,2)`), non-negative remaining seats, creation and update timestamps |
| `bookings` | Integer ID, indexed foreign keys to user and event, positive ticket count, historical total (`NUMERIC(22,2)`), booking timestamp, status (`confirmed` or `cancelled`) |

A user can have many bookings, and an event can have many bookings. The booking
foreign keys preserve referential integrity and prevent deleting records that
have booking history. Monetary values use Python `Decimal` and travel through
the API as decimal strings. The application stores and compares timestamps
in UTC and displays event times in the viewer's timezone.

## Run locally

Install Git, Python 3.12, uv, Docker with the Compose plugin, and npm with
Node.js 20.19.x or 22.12+. Start Docker. Clone the supplied repository URL or
the supplied Git bundle. In these commands, set `repository_source` to the URL
or path the submission provides.

```sh
repository_source='REPLACE_WITH_REPOSITORY_URL_OR_BUNDLE_PATH'
git clone "$repository_source" evently
cd evently

cp .env.example .env
python3.12 -c 'import secrets; print("\nJWT_SECRET=" + secrets.token_urlsafe(48))' >> .env
cp frontend/.env.example frontend/.env

docker compose up -d --wait
docker compose ps
```

Run the copy and secret generation commands once on a fresh checkout. Both
database services use persistent volumes and loopback-only ports. Development
uses `tickets` on port 55432. Tests use `tickets_test` on port 55433. If a port
is occupied, update the port and matching database URL in the root `.env`.

### Environment variables

| File | Variable | Local configuration |
|---|---|---|
| Root `.env` | `POSTGRES_PASSWORD`, `TEST_POSTGRES_PASSWORD` | The example contains disposable credentials for the two local databases. Keep each value in sync with its URL. |
| Root `.env` | `POSTGRES_PORT`, `TEST_POSTGRES_PORT` | Host ports for the development and test PostgreSQL services. |
| Root `.env` | `DATABASE_URL`, `TEST_DATABASE_URL` | SQLAlchemy `postgresql+psycopg://` URLs. Use the dedicated `tickets_test` database and role for tests. |
| Root `.env` | `JWT_SECRET` | Random signing key of at least 32 bytes. Generate it with the setup command. |
| Root `.env` | `CORS_ALLOWED_ORIGINS` | JSON array of exact origins. The example allows the Vite frontend on port 5173 via localhost and 127.0.0.1. An empty array disables cross-origin access. |
| Frontend `.env` | `VITE_API_BASE_URL` | API origin. The local example uses `http://127.0.0.1:8000`. Values in `VITE_*` are public to the browser. |

Backend process environment variables override the root file. Both real
`.env` files are ignored by Git.

### Migrate and start FastAPI

From the repository root, in the first terminal:

```sh
cd backend
uv sync --locked --python 3.12
uv run --locked alembic upgrade head
uv run --locked alembic current
uv run --locked alembic check
uv run --locked uvicorn app.main:app --host 127.0.0.1 --port 8000
```

From another terminal:

```sh
curl --fail --silent --show-error http://127.0.0.1:8000/health
```

The health endpoint returns `{"status":"ok"}` and checks API liveness. Swagger
UI and the generated OpenAPI schema are served at `/docs` and `/openapi.json`
on the API origin.

### Create an admin

From the repository root, after migrating the development database:

```sh
cd backend
uv run --locked python -m app.cli.create_admin --name "Local Admin" --email admin@example.com
```

Enter and confirm a 12–128 character password at the hidden prompts. Sign in
using that email and password. Public registration always creates a regular
user. If the email already belongs to a user, choose a different email for
the admin.

### Start the frontend

From the repository root, in a separate terminal:

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [Evently](http://127.0.0.1:5173). A fresh database starts with an empty
catalogue. Sign in as the admin, open **Admin**, and select **Create event**.
For example, set the code to `JAZZ-001`, the name to `Harbour Jazz`, the venue
to `Pier Hall`, the category to `Concert`, the start to a future time, the
price to `19.95`, and the seats to `20`. Sign out, register a regular account,
and sign in to book and cancel tickets.

To stop the stack, stop FastAPI and Vite with Ctrl+C and run
`docker compose stop` from the root. This keeps both database volumes.

## API reference

Send `Authorization: Bearer <access_token>` on authenticated routes. See the
[API contract](docs/api-contract.md) for complete fields and error responses.

| Method and route | Access | Input or behavior |
|---|---|---|
| `POST /api/auth/register` | Public | `name`, `email`, `password`; returns a regular-user profile |
| `POST /api/auth/login` | Public | `email`, `password`; returns an access token, bearer token type and profile |
| `GET /api/auth/me` | Signed in | Returns the current database-backed user profile |
| `GET /api/events` | Signed in | Upcoming events ordered by start time and ID |
| `GET /api/events/search` | Signed in | Optional `name`, `venue`, `category`, `start_date`, `end_date`, `min_price`, `max_price` |
| `POST /api/events` | Admin | `event_code`, `name`, `venue`, `category`, `event_datetime`, `ticket_price`, `seats_available` |
| `PUT /api/events/{id}` | Admin | Full replacement of the six event detail fields. Omit `seats_available`. |
| `DELETE /api/events/{id}` | Admin | Returns 204 on deletion or 409 if booking history exists |
| `POST /api/events/{id}/add-seats` | Admin | `{"seats": 50}` with a positive JSON integer |
| `POST /api/events/{id}/book` | Signed in | `{"tickets": 2}` with a JSON integer from 1 to 5 |
| `GET /api/bookings/me` | Signed in | Owner's confirmed and cancelled bookings, newest first |
| `POST /api/bookings/{id}/cancel` | Booking owner | Cancels once before the event starts and returns the updated booking |

## Transactions and design decisions

- Booking locks the event with `SELECT FOR UPDATE` before reading the database
  clock and checking inventory. It commits the booking and inventory reduction
  together. Cancellation locks the event first and the booking second, checks
  ownership, time and status again, and commits seat restoration and status
  together. Failed writes roll back. Admin inventory writes share the event lock.
- Remaining seats change through booking, cancellation and Add seats. PUT
  updates event details only. Deletion returns a conflict for any booking
  history, including cancelled bookings. Booking totals and original booking
  timestamps remain unchanged when an event is edited or a booking cancelled.
- Name and venue use case-insensitive substring matching. Category uses
  case-insensitive exact matching. Supplied filters combine with AND.
  Date-only bounds include the full UTC boundary days. Timestamp bounds
  require a timezone offset and are inclusive. Price bounds are inclusive.
- The admin form converts local time to a UTC timestamp. In a repeated local
  hour at the end of daylight saving time, it uses the earlier occurrence.
- The SPA stores the access token in tab-scoped `sessionStorage` to survive
  reloads, and reloads the user profile from the API. JavaScript on the origin
  can read the token, so XSS could expose it. Signing out clears local state.
  Issued tokens expire after 30 minutes. There is no server-side token
  revocation or refresh-token flow.

## Testing and TDD

From the repository root, with the setup dependencies installed:

```sh
docker compose up -d --wait postgres-test
(cd backend && uv run --locked ruff check . && uv run --locked ruff format --check .)
(cd backend && uv run --locked pytest --cov=app --cov-branch --cov-report=term-missing)
(cd frontend && npm run lint && npm run format:check && npm test && npm run build)
(cd frontend && npx playwright install chromium)
(cd backend && uv run --locked python -m scripts.run_e2e)
```

The backend tests migrate a unique PostgreSQL schema for each run and clean up
only that schema. Concurrency tests coordinate independent connections and
assert the final inventory and booking rows. The browser runner provisions a
separate database and verifies persistence across API and PostgreSQL restarts.
See the [integration guide](docs/integration.md) for using an installed
Chromium browser and for manual procedures.

Backend features were developed in groups using failing tests, passing
implementations and refactoring where meaningful. The history records, for
example, booking RED `97c477e` and GREEN `803e6f1`, and audit RED `054402b`
and GREEN `f785bbb`. Some Stage 3 edge cases reproduced during GREEN do
not have individual RED commits. See the
[traceability matrix](docs/requirement-traceability.md) for the Git audit and
the [test report](docs/test-report.md) for observed results.

## Application screenshots

These screenshots were captured by Playwright against the running React,
FastAPI and PostgreSQL stack with disposable fixture data.

### Registration

![Evently registration form](docs/screenshots/registration.png)

### Upcoming events

![Discover dashboard with upcoming events and seat counts](docs/screenshots/discovery.png)

### Search and filtering

![Search form with venue, category, date and price filters applied](docs/screenshots/search.png)

### Ticket booking

![Booking dialog for two Harbour Jazz tickets with a total of 39.90](docs/screenshots/booking-dialog.png)

### My Bookings

![Confirmed booking showing the original total and a cancel action](docs/screenshots/my-bookings.png)

### Cancelled booking

![Cancelled booking remains in history with its original total](docs/screenshots/cancelled-booking.png)

### Admin event management

![Admin upcoming events table with create, edit, add seats and delete controls](docs/screenshots/admin.png)

### Mobile discovery

![Discovery page at a 390 pixel viewport with stacked filters and event cards](docs/screenshots/discover-390.png)

## My AI Usage

### AI tools used

- ChatGPT
- OpenAI Codex

### How I used AI

I used ChatGPT to understand the assessment requirements, evaluate architectural decisions, identify important edge cases, and divide the implementation into manageable development stages.

I used Codex during implementation to assist with writing tests, developing backend APIs, building frontend components, debugging issues, reviewing code, and preparing project documentation.

The development process was divided into incremental stages rather than generating the entire application through a single prompt. Particular attention was given to Test-Driven Development, authentication, database transactions, concurrent ticket bookings, and cancellation rules.

### Personal reflection

Using AI helped me approach the assignment in a more structured manner and reduced the time spent on repetitive implementation tasks. It was particularly useful for identifying edge cases and exploring different approaches to backend design.

One of my key takeaways was that generating working code and building reliable software are different things. AI-generated implementations still require careful validation, especially when dealing with authentication, database consistency, concurrency, and business rules.

This assignment reinforced the importance of writing meaningful tests, understanding implementation decisions, and maintaining a transparent development history.

I view AI as a development assistant rather than a replacement for engineering judgment. The responsibility for understanding, validating, and maintaining the final implementation remains with me.

### Project record

- **ChatGPT** helped analyze the assessment, plan the architecture and draft
  the stage-by-stage development prompts.
- **Codex** assisted with implementation, test generation, debugging,
  full-stack verification, code review and documentation.
- **ImageGen** generated the concert photo used on the discovery page. The
  screenshots above are browser captures of the application.

AI suggestions were checked against the assessment, actual route contracts,
test failures and subsequent passing runs. PostgreSQL integration tests verified
constraints and row locking. Browser journeys verified that the frontend and
backend worked together. Work was organized into small stages and Git commits
with AI co-author trailers.

Two examples of why verification mattered are timestamp validation and
cancellation focus. The initial parser accepted malformed timestamps that
Python normalized, and the cancellation dialog left keyboard focus on the
page body after its trigger disappeared. Both were reproduced with failing
tests before fixes were committed.

The original conversation histories are a separate deliverable. See the
[submission checklist](docs/submission.md) for their status.

## Deployment

[Live Evently frontend](https://event-ticket-booking-frontend-iota.vercel.app/) ·
[Live API health](https://evently-ticket-api.onrender.com/health)

The [deployment guide](docs/deployment.md) records the verified live flows,
setup and free-plan limits. The Render API can take about a minute to wake
after inactivity. If the first request times out, let the API start and retry.

## Known limitations

The local setup uses Docker PostgreSQL. The hosted assessment demo uses
Neon and free hosting with cold starts.
The catalogue and booking history return complete result sets without
pagination. Browser verification used Chromium at desktop, tablet and
mobile widths. The [submission checklist](docs/submission.md) tracks the
AI histories and other handoff items.
