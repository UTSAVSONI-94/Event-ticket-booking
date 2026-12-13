# Production deployment

Stage 17 preparation for the Evently assessment demo. See the
[submission checklist](submission.md#deployment) for the gate and current
deployment status.

## Hosting plans

Provider documentation checked on 13 December 2026. Account-specific
eligibility, quotas and provisioning remain to be confirmed in the dashboards.

| Service | Plan and limits |
|---|---|
| Vercel frontend | Hobby costs $0 and is intended for personal, non-commercial use. Confirm eligibility for this assessment demo before provisioning. [Vercel Hobby](https://vercel.com/docs/plans/hobby) |
| Render API | Free web service at $0, with 750 hours per workspace per calendar month. The service sleeps after 15 idle minutes and can take about a minute to wake. Free instances lack an interactive shell and a pre-deploy command. Render recommends this tier for demos and hobby workloads. Starter compute is listed at $7/month. [Free services](https://render.com/docs/free) · [Deploy steps](https://render.com/docs/deploys) · [Pricing](https://render.com/pricing) |
| Neon PostgreSQL | Free at $0, with 100 CU-hours and 5 GB public transfer per project per month and 1 GB storage per project. Compute sleeps after five idle minutes. Hitting compute or transfer limits can suspend access until the next period. [Neon plans](https://neon.com/docs/introduction/plans) |

## Configure the services

1. Sign in to Vercel, Render and Neon. Use a private source repository
   authorized for Render access. Set the Vercel project root to `frontend`
   if importing that repository, or deploy from `frontend/` using the
   Vercel CLI. Confirm the canonical HTTPS frontend URL for the CORS
   allowlist. Disable automatic deployment until the settings are complete.
2. Create a dedicated, empty Neon database in a region close to Render.
   Use Neon's direct connection URL for the single API instance and Alembic.
   Change only the URL scheme from `postgresql://` to
   `postgresql+psycopg://`. Keep the provider's TLS query settings,
   including `sslmode=require`. Use a role scoped to the application
   database with the privileges needed by the migration and application.
   Start from migrations only. Keep local databases, dumps, seed scripts
   and test runners out of this workflow.
3. Create a single Python web service on Render using the Free compute
   option for the assessment demo. Set the root directory to `backend`,
   the build command to `uv sync --locked --no-dev`, and the health check
   path to `/health`. Set the start command below. It runs idempotent
   Alembic upgrades before accepting traffic and fails startup if the
   migration fails. Run only one instance with these startup migrations.
   [Render FastAPI setup](https://render.com/docs/deploy-fastapi) ·
   [Render uv support](https://render.com/docs/uv-version)

   ```sh
   uv run --locked --no-dev alembic upgrade head && exec uv run --locked --no-dev uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
   ```

   Set the following in the Render dashboard.

   | Variable | Value |
   |---|---|
   | `PYTHON_VERSION` | A supported full Python 3.12 patch version. |
   | `DATABASE_URL` | The dedicated TLS-enabled Neon SQLAlchemy URL. |
   | `JWT_SECRET` | A new unique signing secret, generated privately with `python3.12 -c 'import secrets; print(secrets.token_urlsafe(48))'`. Keep it stable across restarts. |
   | `CORS_ALLOWED_ORIGINS` | JSON array with the exact canonical Vercel HTTPS origin. Use no wildcard, trailing slash, or localhost origin. |

   Keep `DATABASE_URL` and `JWT_SECRET` in the provider's secret settings
   and leave `TEST_DATABASE_URL` unset. Deploy and check the Alembic startup
   output and HTTPS `/health` response. That endpoint checks API liveness.
   Live database-backed requests verify database connectivity.
4. In Vercel, choose the Vite preset, `npm ci` as the install command,
   `npm run build` as the build command, and `dist` as the output
   directory. Set the production `VITE_API_BASE_URL` to the Render HTTPS
   origin before building. Vite exposes the URL publicly in its bundle.
   The checked-in rewrite lets browser refreshes on SPA routes reach
   React Router. [Vercel Vite routing](https://vercel.com/docs/frameworks/frontend/vite#using-vite-to-make-spas)
5. Create the production admin from a trusted local interactive terminal
   once the migration succeeds. Use a fresh shell, read the dedicated
   database URL without echoing it, and enter the admin password at the
   CLI's hidden prompts. Confirm the target Neon host and database before
   running the command. Keep both secrets out of chat, Git and shell history.

   ```sh
   cd backend
   uv sync --locked --no-dev --python 3.12
   bash -c 'read -rsp "Production DATABASE_URL: " DATABASE_URL || exit 1
   printf "\n"
   export DATABASE_URL
   uv run --locked --no-dev python -m app.cli.create_admin --name "Evently Admin" --email "$1"' _ 'YOUR_ADMIN_EMAIL'
   ```

## Local preparation checks

The production-only Python dependency install and offline Alembic SQL
generation through revision `0001` passed. The frontend lint and format
checks and all 62 component tests passed. The production frontend build
passed with a placeholder HTTPS API origin, and the generated JavaScript
contained that origin. All six browser journeys and both restart checks
passed against the local disposable PostgreSQL stack. These checks did not
exercise hosted HTTPS, the Vercel rewrite, managed database connectivity
or provider health checks.

## Verify the live deployment

- Open the HTTPS frontend and API health URL, and refresh a deep link.
  Check that API requests use the HTTPS Render origin, that the canonical
  Vercel origin passes CORS, and that an unrelated origin is denied.
- Register and sign in with a disposable reviewer account. Verify that
  a regular user cannot access admin routes or operate on another user's
  booking. Check authorization directly against the API as well.
- Sign in as the administrator and create a clearly labeled verification
  event with a known future date, price and seat count. As the regular user,
  find it with search filters, book tickets, and check the exact inventory
  decrease and the booking history entry. Cancel and verify the cancelled
  entry and exact seat restoration.
- Restart or redeploy the API against the same Neon database. Sign in again
  and confirm that the event, inventory and booking state persist.
- Use synthetic information only. Application rules retain cancelled
  bookings and prevent deletion of events with booking history. Use a
  disposable verification database if the public catalogue must start
  empty, then switch to a fresh migrated database and recheck the final
  URLs and configuration.
- Record only the verified URLs, results, plans and observed limitations in
  the README and submission checklist. A cold Render API can take longer
  to wake than the frontend's 15-second request timeout. Check `/health`
  first and retry the user action after the API is ready.
