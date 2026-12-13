# Incubyte assessment traceability and quality audit

The source is the four-page *TDD Kata: Event Ticket Booking System* assessment.
Page numbers below refer to that PDF. The API contract and instructions for
reproducing the isolated verification are maintained separately.
[API contract](api-contract.md) · [Integration guide](integration.md)

## Backend requirements

| PDF | Requirement | Implementation | Verification | Status |
|---|---|---|---|---|
| 1 | Use a permitted REST backend | [FastAPI application](../backend/app/main.py), [routers](../backend/app/api/) | [OpenAPI contract tests](../backend/tests/test_api_contract.py) | Verified |
| 1 | Durable database persistence | [PostgreSQL Compose](../compose.yaml), [session factory](../backend/app/db/session.py), [initial migration](../backend/alembic/versions/0001_create_user_event_and_booking_tables.py) | [Database integration tests](../backend/tests/test_database.py), [restart scenario](../frontend/e2e/persistence.spec.ts) | Verified |
| 1 | Register with `POST /api/auth/register` | [Auth router](../backend/app/api/auth.py), [auth service](../backend/app/services/auth.py) | [Registration and credential tests](../backend/tests/test_auth.py), [browser journeys](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | Log in with `POST /api/auth/login` | [Auth router](../backend/app/api/auth.py), [JWT and Argon2 helpers](../backend/app/core/security.py) | [Login and token tests](../backend/tests/test_auth.py), [browser journeys](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | Token-based authentication for event and booking routes | [Current-user dependency](../backend/app/api/dependencies.py), [token validation](../backend/app/core/security.py) | [Auth cases](../backend/tests/test_auth.py), [route contract](../backend/tests/test_api_contract.py), [security journey](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | Admin creates via `POST /api/events` | [Event router](../backend/app/api/events.py), [event service](../backend/app/services/events.py) | [Admin and creation cases](../backend/tests/test_events.py), [admin browser journey](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | `GET /api/events` lists all upcoming events | [Event service](../backend/app/services/events.py) | [Ordering, sold-out visibility and past-event exclusion](../backend/tests/test_events.py), [discovery journey](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | `GET /api/events/search` supports name, venue, category, date range and price range | [Search validation](../backend/app/schemas/events.py), [parameterized filters](../backend/app/services/events.py) | [Individual and combined filters](../backend/tests/test_events.py), [filtered browser requests](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | Admin updates via `PUT /api/events/{id}` | [Event router](../backend/app/api/events.py), [event detail schema](../backend/app/schemas/events.py), [event service](../backend/app/services/events.py) | [Update permissions, duplicate codes and unchanged inventory](../backend/tests/test_events.py), [admin browser journey](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | Admin deletes via `DELETE /api/events/{id}` | [Event service](../backend/app/services/events.py), [booking foreign keys](../backend/app/models/booking.py) | [Delete success, missing resource and preserved history](../backend/tests/test_events.py), [admin browser journey](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | `POST /api/events/{id}/book` accepts ticket count and reduces seats | [Event router](../backend/app/api/events.py), [booking transaction](../backend/app/services/bookings.py) | [Booking and concurrency cases](../backend/tests/test_bookings.py), [browser booking](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | Admin adds seats via `POST /api/events/{id}/add-seats` | [Admin dependency](../backend/app/api/dependencies.py), [inventory service](../backend/app/services/events.py) | [Seat validation, permissions and concurrent additions](../backend/tests/test_events.py), [admin browser journey](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | `GET /api/bookings/me` returns the current user's bookings | [Bookings router](../backend/app/api/bookings.py), [owner-scoped joined query](../backend/app/services/bookings.py) | [Isolation, event fields and query count](../backend/tests/test_booking_history.py), [browser history](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | Owner cancels via `POST /api/bookings/{id}/cancel` | [Bookings router](../backend/app/api/bookings.py), [cancellation transaction](../backend/app/services/bookings.py) | [Ownership, admin denial and double cancellation](../backend/tests/test_cancellation.py), [security journey](../frontend/e2e/journeys.spec.ts) | Verified |
| 1 | Event ID, code, name, venue, category, date and time, price, and available seats | [Event model](../backend/app/models/event.py), [event schemas](../backend/app/schemas/events.py) | [Schema and persistence constraints](../backend/tests/test_database.py), [event API field assertions](../backend/tests/test_events.py) | Verified |
| 2 | Unique event codes, with clear rejection on create or update | [Unique constraint](../backend/app/models/event.py), [precheck and database conflict handling](../backend/app/services/events.py) | [Duplicate create and update, plus synchronized insert race](../backend/tests/test_events.py) | Verified |
| 2 | Whole ticket count of at least one, bounded by availability. Invalid requests preserve seats. | [Strict ticket schema](../backend/app/schemas/bookings.py), [locked availability check](../backend/app/services/bookings.py) | [Invalid quantities, insufficient inventory and unchanged rows](../backend/tests/test_bookings.py) | Verified |
| 2 | Events whose start time has arrived cannot be booked | [PostgreSQL clock and locked time check](../backend/app/services/bookings.py) | [Past and exact-start booking cases](../backend/tests/test_bookings.py), [security journey](../frontend/e2e/journeys.spec.ts) | Verified |
| 2 | Persist user, event, ticket count, total at booking time, booking time and status | [Booking model](../backend/app/models/booking.py), [Decimal calculation and snapshot](../backend/app/services/bookings.py) | [Persistence and price-change cases](../backend/tests/test_bookings.py), [restart scenario](../frontend/e2e/persistence.spec.ts) | Verified |
| 2 | Cancel once, by the owner and before the event starts. Restore tickets and preserve history. | [Cancellation service](../backend/app/services/bookings.py), [status and history schemas](../backend/app/schemas/bookings.py) | [Exact-start, repeat, rollback and concurrent cancellation cases](../backend/tests/test_cancellation.py), [restored inventory journey](../frontend/e2e/journeys.spec.ts) | Verified |

## Frontend requirements

| PDF | Requirement | Implementation | Verification | Status |
|---|---|---|---|---|
| 2 | HTML5, CSS3, Tailwind and React SPA | [HTML entry](../frontend/index.html), [React routes](../frontend/src/App.tsx), [Tailwind styles](../frontend/src/styles.css), [Vite config](../frontend/vite.config.ts) | TypeScript and production build, [routing tests](../frontend/src/App.test.tsx) | Verified |
| 2 | Registration and login forms | [Account page](../frontend/src/pages/AccountPage.tsx), [account validation](../frontend/src/pages/account-validation.ts), [authentication context](../frontend/src/auth/AuthProvider.tsx) | [Account tests](../frontend/src/pages/AccountPage.test.tsx), [browser auth and refresh](../frontend/e2e/journeys.spec.ts) | Verified |
| 2 | Dashboard shows upcoming events | [Discover page](../frontend/src/pages/DiscoverPage.tsx), [catalogue client](../frontend/src/events/useEventCatalogue.ts), [event cards](../frontend/src/events/EventCard.tsx) | [Rendering, empty, error and reload states](../frontend/src/pages/DiscoverPage.test.tsx), [browser discovery](../frontend/e2e/journeys.spec.ts) | Verified |
| 2 | Search and filter events | [Filter form](../frontend/src/events/EventFilters.tsx), [server query client](../frontend/src/events/useEventCatalogue.ts) | [Filter payload, range validation, clearing and stale responses](../frontend/src/pages/DiscoverPage.test.tsx), [browser filter request](../frontend/e2e/journeys.spec.ts) | Verified |
| 2 | Book controls choose ticket count and disable on sold-out or started events | [Event card](../frontend/src/events/EventCard.tsx), [booking dialog](../frontend/src/events/BookingDialog.tsx) | [Seat limits, totals, pending, conflict and disabled cases](../frontend/src/pages/DiscoverPage.test.tsx), [browser booking](../frontend/e2e/journeys.spec.ts) | Verified |
| 2 | My Bookings lists the user's records and offers Cancel where eligible | [My Bookings page](../frontend/src/pages/MyBookingsPage.tsx), [booking card](../frontend/src/bookings/BookingCard.tsx), [cancellation confirmation](../frontend/src/bookings/CancellationDialog.tsx) | [History, cancellation, focus and refreshed seats](../frontend/src/pages/MyBookingsPage.test.tsx), [browser cancellation](../frontend/e2e/journeys.spec.ts) | Verified |
| 2 | Admin UI creates, updates, deletes and adds seats | [Admin page](../frontend/src/pages/AdminPage.tsx), [responsive table](../frontend/src/admin/AdminEventTable.tsx), [mutation dialogs](../frontend/src/admin/AdminEventDialog.tsx), [route guards](../frontend/src/auth/RouteGuards.tsx) | [Admin component tests](../frontend/src/pages/AdminPage.test.tsx), [admin and regular-user journeys](../frontend/e2e/journeys.spec.ts) | Verified |
| 2 | Visually appealing and responsive design | [Design tokens and responsive styles](../frontend/src/styles.css), [page layout](../frontend/src/components/PageLayout.tsx) | Visual review of Discover and Admin at 1280, 768 and 390 px, plus [overflow and keyboard checks](../frontend/e2e/journeys.spec.ts). Aesthetic quality is subjective. | Responsive behavior verified |

## Engineering, submission and AI requirements

| PDF | Requirement | Implementation or evidence | Verification | Status |
|---|---|---|---|---|
| 2 | Meaningful test-first development, visible Red–Green–Refactor and high coverage | [Backend tests](../backend/tests/), [frontend tests](../frontend/src/), [Playwright suites](../frontend/e2e/) | Commit progression and final results below | RED and GREEN verified for backend feature groups. Separate audit fixes follow reproduced regressions. |
| 2 | Clean, readable, maintainable code with clear naming, comments and sensible design | [Thin routers](../backend/app/api/), [services](../backend/app/services/), [Pydantic schemas](../backend/app/schemas/), [React components](../frontend/src/components/) | Static review, Ruff, ESLint, type-check and tests | Reviewed |
| 3 | Frequent, descriptive Git commits | Local commit history | Conventional subjects and staged feature progression reviewed | Verified |
| 3 | Attribute AI collaborators on each assisted commit with the required trailer | Commit bodies, [My AI Usage](../README.md#my-ai-usage) | All 42 pre-audit commits contain the Codex trailer and two preceding empty lines. ChatGPT is credited on foundation commit `a2fc245` and ImageGen on frontend asset commit `d526a3d`. | Verified for known tools in the available record |
| 3 | README explains which AI tools were used, how they were used and their impact | [My AI Usage](../README.md#my-ai-usage) | Author-provided personal reflection, factual AI usage and commit attribution | Verified |
| 3 | Be prepared to discuss AI use in an interview | [My AI Usage](../README.md#my-ai-usage) and commit history provide evidence | Interview readiness is personal and was not assessed | Unverified |
| 3 | README explains the project and local setup for backend and frontend | [README](../README.md), [integration setup](integration.md) | See the [Stage 16 test report](test-report.md). | Verified |
| 3 | README includes screenshots of the final application | [README screenshots](../README.md#application-screenshots) | Eight actual browser captures from the isolated Playwright run | Verified |
| 3 | Test report with actual results | [Stage 16 test report](test-report.md) and [integration commands](integration.md) | Fresh results recorded from observed backend, frontend and browser runs | Verified |
| 3–4 | Complete original AI histories in `prompts/` or public share links. Complete labeled transcripts if export is unavailable. | [prompts/](../prompts/) contains one supplied ChatGPT share link | No original exports or Codex links are present. See the [submission checklist](submission.md#conversation-inventory) for verification status. | Pending |
| 4 | Fresh repository, with first commit after assessment receipt | Root commit `7de9492`, dated 12 December 2026 at 16:15:45 IST | New repository initialization is documented in the work record. The actual assessment receipt timestamp was not independently verified. | Fresh repository verified. Receipt timing unverified. |
| 4 | Original implementation. No copied assessment repository. | Fresh Git root and successive tests and implementations | Repository evidence is consistent with original work. External provenance was not independently verified. | Reviewed locally |
| 3–4 | Submit a public GitHub link or a verified Git bundle | [Submission checklist](submission.md) | Final sharing is pending the conversation histories and submission choice. The supplied PDF has a placeholder for the upload URL. | Incomplete |
| 4 | Optional live deployment link | No deployment link is present | Deployment was outside this stage | Optional, not done |

## Code and security findings

- **Transactions and locks.** A request owns one synchronous SQLAlchemy
  session. Booking, cancellation, admin updates, deletion and seat additions
  share the event row lock. Cancellation takes it before locking the booking.
  Booking and cancellation read PostgreSQL's wall clock after locking, and
  PostgreSQL tests exercise rollback, oversell prevention, duplicate
  cancellation and mixed booking and cancellation. The reviewed routes have
  no path that takes the booking row lock and then the event row lock.
- **Database constraints and queries.** The migration and models enforce unique
  email and event code, valid roles and statuses, positive booking counts,
  non-negative inventory and prices, and restricted booking foreign keys.
  Booking history joins event data in one query. Search uses bound SQLAlchemy
  expressions and escapes literal pattern characters. Event responses reload
  the changed row once for a consistent post-write snapshot.
- **Money, time and input.** Prices use PostgreSQL NUMERIC and Python Decimal.
  Search matches exact Decimal bounds against stored cent values. Booking
  history uses the stored total. Database timestamps are timezone-aware and
  normalized to UTC. The audit reproduced acceptance of an invalid date-time
  separator and invalid timezone-offset minutes on create and search. The
  validation correction preserves accepted UTC and numeric-offset timestamps.
- **Authentication and credentials.** Argon2id, HS256 signature and expiry
  checks, fixed public registration role, and database-backed authorization
  were verified. Direct API tests cover unauthorized admin mutations and
  foreign booking cancellation. Responses redact validation inputs and omit
  password hashes. An explicit CORS allowlist controls browser origins.
  The current signing key was absent from tracked history, and scanned history
  contained no real `.env` files or high-confidence private-key or token
  patterns. Disposable examples and test fixtures are intentional.
- **React and accessibility.** The live frontend uses Axios and React text
  rendering. No runtime mocks, raw HTML injection, debug logging or unused
  imports were found. Loading, error and empty states are exercised in
  component and browser tests. The audit reproduced lost keyboard focus
  after a successful cancellation removed the trigger. Focus now moves to
  the cancellation confirmation. The documented sessionStorage design
  exposes the bearer token to JavaScript on the origin if XSS occurs.

## Test-driven commit evidence

| Feature | RED | GREEN |
|---|---|---|
| Health and PostgreSQL schema | `7de9492`, `3c4cd9a` | `a2fc245`, `d9f8eec` |
| Auth and protected profile | `bb4bfbf`, `c59dd72` | `471a132`, `a90ad93` |
| Event creation and listing, update and deletion, seat addition | `38b3b4f`, `44754a2`, `f2f75a4` | `8a4f0e4`, `08f4140`, `88df506` |
| Search and numeric bound regression | `473ba0f`, `3c2375d` | `a4346e3`, `2976797` |
| Booking, history and cancellation | `97c477e`, `bbab6cc`, `94a6c97` | `803e6f1`, `136cec2`, `02e666d` |
| API contract and CORS | `adcda3c` | `ae113c0` |
| Frontend dashboards, booking and admin | `9bb34e8`, `4681f25`, `69200ec` | `71c1067`, `a28278e`, `66094d3` |
| Layout regressions from browser verification | `94067b7` | `1126b04` |
| Audit timestamp and focus regressions | `054402b` | `f785bbb` |

Several initial RED runs stopped at missing routes, fixtures, or modules.
Stage 3 added some edge-case tests during the GREEN work after reproducing
them locally. Those individual failures are not represented by separate Git
commits. The Stage 10 profile contract failed before implementation, and
the PostgreSQL-backed RED cases were rerun from a copy of the RED commit
after Docker recovered. The history was preserved. Separate REFACTOR
commits were not recorded for every cycle.

## Audit results

| Check | Observed result |
|---|---|
| Backend Ruff lint and format | Passed |
| PostgreSQL backend suite | 215 passed, including concurrent booking and cancellation, rollback, and authorization tests |
| Backend coverage | 97.60% statements (691/708), 91.35% branches (95/104), 96.80% combined |
| Alembic against an isolated PostgreSQL test schema | Downgrade to base and upgrade to head passed. Alembic detected no schema drift. |
| Frontend ESLint, Prettier, and production build | Passed |
| Frontend component suite | 61 passed |
| Playwright in Chrome | Six journey scenarios and two persistence checks passed. The suite covered 1280, 768, and 390 px layouts, keyboard focus, and persistence across API and PostgreSQL container restarts. |
| Frontend production dependency advisories | `npm audit --omit=dev` reported zero advisories. An external Python dependency scan was outside the checks performed. |

Run from `backend/`:

```sh
.venv/bin/ruff check .
.venv/bin/ruff format --check .
.venv/bin/pytest --cov=app --cov-branch --cov-report=term-missing
.venv/bin/python -m scripts.run_e2e
```

The browser run used an installed Chrome executable via
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. The backend suite emitted a Starlette
TestClient deprecation warning for its HTTPX integration.

Run from `frontend/`:

```sh
npm run lint
npm run format:check
npm test
npm run build
npm audit --omit=dev
```
