# Test report

## Stage 16.1 final rerun

**Executed 13 December 2026 (IST)** against local commit `842988e` on
macOS arm64. The dedicated PostgreSQL test container was healthy before
Pytest ran. The backend used Python 3.12.6 and Pytest 9.2.0. The frontend
used Node.js 24.5.0, Vitest 4.0.18 and Vite 7.3.8.

| Check | Observed result |
|---|---|
| Backend Pytest | 215 passed, 0 failed, 0 skipped. One Starlette TestClient deprecation warning. |
| Backend coverage | 691 of 708 lines (97.60%) and 95 of 104 branches (91.35%). Pytest displayed 97% combined coverage, rounded. |
| Frontend Vitest | 62 passed in 8 files, 0 failed, 0 skipped. |
| Frontend production build | Passed. TypeScript checking and Vite bundling completed. |

```sh
docker compose up -d --wait postgres-test
(cd backend && uv run --locked pytest --cov=app --cov-branch --cov-report=term-missing)
(cd frontend && npm test && npm run build)
```

Playwright, lint and the clean-clone checks below are prior Stage 16 results.

## Stage 16 verification

**Executed 13 December 2026 (IST)** on macOS arm64 using Python 3.12.6,
Node.js 24.5.0, uv 0.11.16 and Docker Engine 29.5.3. PostgreSQL 18.7 ran in
Docker Compose. Backend API tests used a unique schema in the dedicated
`tickets_test` database. Playwright used installed Google Chrome, a separate
disposable PostgreSQL instance, and actual FastAPI and Vite servers.

| Check | Observed result |
|---|---|
| Backend Pytest | 215 passed, 0 failed, 0 skipped |
| Backend line coverage | 97.60% (691 of 708 executable lines) |
| Backend branch coverage | 91.35% (95 of 104 branches) |
| Backend combined coverage | 96.80% |
| Ruff linter and formatter checks | Passed |
| Frontend Vitest | 61 passed in 8 files, 0 failed, 0 skipped |
| ESLint, Prettier and production build | Passed |
| Playwright journeys | 6 passed, 0 failed, 0 skipped |
| Playwright persistence | 1 passed after restarting FastAPI and 1 passed after restarting the same PostgreSQL container |
| Screenshot evidence | Eight live screenshots saved under [screenshots](screenshots/). Responsive checks ran at 1280, 768 and 390 px. |

## Commands

The PostgreSQL-backed tests and frontend checks ran from the working checkout.
JSON coverage and JUnit XML were generated locally in the system temporary
directory. The commands below also reproduce those machine reports.

```sh
docker compose up -d --wait postgres-test
docker compose exec -T postgres-test psql -U tickets_test -d tickets_test -Atc 'SHOW server_version'
(cd backend && uv run --locked ruff check . && uv run --locked ruff format --check .)
(cd backend && uv run --locked pytest --cov=app --cov-branch --cov-report=term-missing --cov-report=json:/tmp/evently-stage16-coverage.json --junitxml=/tmp/evently-stage16-backend.xml)
(cd frontend && npm run lint && npm run format:check && npm test && npm run build)
```

The Playwright run set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to the locally
installed Chrome executable and ran this command:

```sh
(cd backend && uv run --locked python -m scripts.run_e2e)
```

The runner applied migrations, executed the six journeys, restarted FastAPI
and reran the persistence check, restarted PostgreSQL and reran it again.
It removed only its own disposable container and database volume.

## Clean-clone verification

A clean local Git clone installed the locked Python and npm dependencies,
generated its own ignored signing key and started both development and test
PostgreSQL services. It used host ports 55442 and 55443 because the original
checkout used the defaults. The README explains the corresponding URL
changes. Alembic reached revision `0001 (head)` and reported no pending
schema changes. The admin CLI accepted a password at its hidden prompts.
FastAPI returned HTTP 200 for liveness and served the OpenAPI schema.
Vite served the Evently entry page at the documented URL. The documented
`npx playwright install chromium` command also completed. A second browser
run with that downloaded Chromium passed the same six journeys and both
restart checks without a browser executable override.

`npm audit --omit=dev` reported zero production dependency advisories. The
full `npm audit` reported one critical advisory on Vitest and one moderate
advisory on its mocker dependency. Both affect development dependencies.
The documented workflow runs `vitest run` locally. The lockfile was left
unchanged in this documentation stage.

## Concurrency and rollback

- [Booking tests](../backend/tests/test_bookings.py) passed the coordinated
  oversell cases and verified that an injected insert failure rolls inventory back.
- [Cancellation tests](../backend/tests/test_cancellation.py) passed coordinated
  duplicate cancellation and mixed booking/cancellation cases. They also
  verified rollback of both inventory and status after an injected failure.
- [Event tests](../backend/tests/test_events.py) passed the concurrent unique
  code conflict and simultaneous seat addition cases.

## Limits

No test failed or was skipped in the final suite runs. Backend tests emitted
a Starlette TestClient deprecation warning for HTTPX. Cross-browser coverage
beyond Chromium and production deployment verification were outside this run.
See the [traceability matrix](requirement-traceability.md) for remaining
assessment items.
