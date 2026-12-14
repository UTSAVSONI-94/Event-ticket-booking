# Full-stack integration checks

Use Docker Compose, Python 3.12, uv, and the Node version in
`frontend/package.json`. From the repository root:

```sh
(cd backend && uv sync --locked --python 3.12)
(cd frontend && npm ci && npx playwright install chromium)
(cd backend && uv run python -m scripts.run_e2e)
```

With an existing Chromium-based browser, set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its executable and omit the browser
download. The runner creates a uniquely named Docker Compose project and
PostgreSQL volume, applies Alembic, and starts FastAPI and Vite on loopback.
Fixture accounts and signing keys are disposable. The runner executes the main
journeys, reruns persistence checks after restarting FastAPI, then reruns them
after restarting the same PostgreSQL container. Its cleanup is scoped to the
project it created. Responsive screenshots and test output are saved under
`frontend/test-results/`. Run backend and frontend suites separately:

```sh
docker compose up -d --wait postgres-test
(cd backend && uv run pytest --cov=app --cov-branch --cov-report=term-missing)
(cd frontend && npm test && npm run lint && npm run format:check && npm run build)
```

## Manual check in an isolated database

If Playwright cannot launch, run the two terminals below once Docker is
healthy. Ports 55439, 8001, and 5174 must be free.

Terminal 1, from the repository root:

```sh
stage14_project="evently-manual-$(date +%s)"
export E2E_DB_PORT=55439
export E2E_DB_PASSWORD="$(openssl rand -hex 24)"
export DATABASE_URL="postgresql+psycopg://tickets_e2e:${E2E_DB_PASSWORD}@127.0.0.1:55439/tickets_e2e"
export JWT_SECRET="$(openssl rand -hex 32)"
export CORS_ALLOWED_ORIGINS='["http://127.0.0.1:5174"]'
docker compose -f compose.e2e.yaml -p "$stage14_project" up -d --wait
cd backend
uv run alembic upgrade head
uv run python -m app.cli.create_admin --name "Integration Admin" --email admin@example.com
uv run uvicorn app.main:app --host 127.0.0.1 --port 8001
```

Terminal 2, from the repository root:

```sh
cd frontend
VITE_API_BASE_URL=http://127.0.0.1:8001 npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Open `http://127.0.0.1:5174`. Use the API docs at
`http://127.0.0.1:8001/docs` for direct endpoint checks.

1. Register a regular user, sign in, reload the dashboard, and sign out.
   Confirm a direct visit to My Bookings requires sign-in.
2. Sign in as admin. Create two upcoming events with distinct codes, a venue
   and category, and a known price and seat count. Edit the first event and add
   seats. Try creating an event with its code, then confirm deletion of the
   second event.
3. As the regular user, search the first event by name. Apply venue, category,
   UTC date bounds, and price bounds together. Clear the filters.
4. Open the event, check the displayed estimate for two tickets, confirm,
   and check both inventory and My Bookings.
5. Cancel the booking. Check that it remains visible with its original total
   and cancelled status. Verify restored seats on Discover. Retry cancellation
   through the API and expect 409.
6. Use a second regular user to test a 403 when cancelling a booking owned by
   the first. Verify admin navigation is hidden and all four admin writes
   return 403 to regular credentials. Create a sold-out event and a past event
   with seats. Confirm the sold-out button is disabled and the past event is
   absent from discovery. Try both bookings and an excessive quantity through
   the API and expect 409. The backend suite exercises the concurrency rules.
7. Stop and restart Uvicorn in Terminal 1 using the same command. Verify
   the event and cancelled record are still visible. Stop Uvicorn again and
   run `docker compose -f ../compose.e2e.yaml -p "$stage14_project" restart postgres`
   and `docker compose -f ../compose.e2e.yaml -p "$stage14_project" up -d --wait`
   from `backend/`. Start Uvicorn and repeat the checks.

At widths 1280px, 768px, and 390px, check the layouts and horizontal scrolling.
Use Tab and Enter on the skip link and form controls. Open a booking dialog by
keyboard, press Escape, and confirm that focus returns to its trigger. Throttle
the network to see loading, then block and unblock the events request to check
the error and retry states.

After stopping Uvicorn, remove only the disposable manual project from
`backend/`:

```sh
docker compose -f ../compose.e2e.yaml -p "$stage14_project" down --volumes
```
