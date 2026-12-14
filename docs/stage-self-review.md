# Stages 1–16 self-review

Reviewed the four-page Incubyte assessment, the stage instructions, current
source and lockfiles, the Git patches, and current and historical test output.
The [assessment traceability matrix](requirement-traceability.md) maps the
individual PDF requirements. This review maps the additional stage requirements
and records the strength of the evidence.

## Stage requirements

| Stage and requirement | Implementation | Test and Git evidence | Status |
|---|---|---|---|
| 1. Fresh foundation, Python 3.12, FastAPI health, Git exclusions, docs and prompts, settings, separate PostgreSQL services, volume and health checks, Ruff and Pytest | [App](../backend/app/main.py), [configuration](../backend/app/core/config.py), [Compose](../compose.yaml), [environment example](../.env.example), [tooling](../backend/pyproject.toml) | Archived `7de9492` returned 404 where 200 was expected. `a2fc245` passed 1 test. Stage 16 clean-clone smoke tested the final setup. | Implemented. Receipt timestamp is unverified. |
| 2. Models, constraints, indexes, restrictive history foreign keys, UTC timestamps, synchronous sessions, reversible migration and guarded PostgreSQL tests | [Models](../backend/app/models/), [migration](../backend/alembic/versions/0001_create_user_event_and_booking_tables.py), [sessions](../backend/app/db/session.py), [test guard](../backend/tests/conftest.py) | `3c4cd9a` replay reported 8 failures and 20 fixture errors, including an import of `tests.conftest`. `d9f8eec` passed 28 tests. Stage 15 recorded downgrade and upgrade verification. | Implemented. Several RED cases were blocked by fixture setup and did not exercise a database assertion. |
| 3. Register, login, normalized email, Argon2id, JWT claims and expiry, authorization, admin CLI | [Auth router](../backend/app/api/auth.py), [security](../backend/app/core/security.py), [authorization](../backend/app/api/dependencies.py), [CLI](../backend/app/cli/create_admin.py) | `bb4bfbf` replay had 11 failures and 10 setup errors from an absent auth dependency. `471a132` passed 25 tests. Current tests cover malformed, expired, and tampered tokens, login failures, and privilege assignment. | Implemented. The GREEN patch added NUL and malformed-claim cases without separate RED commits. |
| 4. Protected event CRUD and add seats, strict inputs, concurrent duplicate handling, upcoming order, sold-out visibility and history-safe writes | [Event router](../backend/app/api/events.py), [schemas](../backend/app/schemas/events.py), [service](../backend/app/services/events.py) | The three RED snapshots `38b3b4f`, `44754a2`, `f2f75a4` failed for missing operations. Their corresponding GREEN snapshots passed 23, 40 and 53 tests. `fb1a75e` reproduced two stored-data and UTC edge defects, both passing at `31cac46`. | Verified. PUT excludes inventory. Delete returns 409 for any booking history. |
| 5. Authenticated search, bound SQL parameters, date and Decimal price ranges, case-insensitive matching, AND filters and sort | [Search schema](../backend/app/schemas/events.py), [shared upcoming query](../backend/app/services/events.py), [event router](../backend/app/api/events.py) | `473ba0f` failed with 405 instead of the requested search behavior. `a4346e3` passed 87 event tests. The extreme numeric bounds RED `3c2375d` failed twice, and `2976797` passed 89. | Verified. Inclusive UTC date bounds, exact category, partial name and venue. |
| 6. Strict positive booking quantity, event and availability checks, price snapshot, atomic booking, rollback and oversell prevention | [Booking schema](../backend/app/schemas/bookings.py), [transaction](../backend/app/services/bookings.py) | `97c477e` failed 26 cases with the route absent. `803e6f1` passed all 26, including independent sessions and final data assertions. The RED patch moved existing fixtures without removing event test cases. | Verified. Event lock precedes the time and availability checks. |
| 7. Owner-only history and cancellation, ongoing booking history, UTC boundaries, seat restoration, race protection and rollback | [Booking router](../backend/app/api/bookings.py), [history and cancellation](../backend/app/services/bookings.py) | History `bbab6cc` → `136cec2`: 4 failed → 4 passed. Cancellation `94a6c97` → `02e666d`: 14 failed → 14 passed. Coordinated races and injected failures assert inventory and status. | Verified. Cancellation locks event first, then booking. History loads event details in a joined query. |
| 8. API contract, eleven assessment routes, status codes, CORS, credential redaction, OpenAPI and coverage | [API contract](api-contract.md), [errors](../backend/app/api/errors.py), [app and CORS](../backend/app/main.py), [settings](../backend/app/core/config.py) | `adcda3c` replay had 9 failures and 3 setup errors, including missing app factory. `ae113c0` passed 12 cases. `c7284cc` added checks to already implemented safeguards. Current backend run measured 97.60% line coverage and 91.35% branch coverage. | Verified behavior. The additional safeguards tests were later verification. |
| 9. React foundation, reusable accessible controls and states, routing, API types, styling and tooling | [App](../frontend/src/App.tsx), [components](../frontend/src/components/), [API types](../frontend/src/api/types.ts), [tooling](../frontend/package.json) | `1d63cbd` RED failed to import unfinished components. `d526a3d` GREEN passed 14 tests. Current lint, format, TypeScript and Vite build passed. | Verified foundation. RED did not reach component assertions. |
| 10. Registration and sign-in, field errors, pending guards, session restoration, role guards, logout and unauthorized handling | [Account page](../frontend/src/pages/AccountPage.tsx), [auth context and guards](../frontend/src/auth/), [Axios client](../frontend/src/api/client.ts) | `3304157` replay failed 16 component cases. `c59dd72` replay failed one OpenAPI case for the missing profile route. `a90ad93` passed 19 component cases and 4 API contract cases. The latest Playwright run used the real backend. | Verified. Tab-scoped token storage is documented. Authorization remains server-side. |
| 11. Responsive event dashboard, filtering, stale-response handling, booking totals and inventory refresh | [Discovery](../frontend/src/pages/DiscoverPage.tsx), [events UI](../frontend/src/events/) | `9bb34e8` failed all 11 discovery component tests. `71c1067` passed all 11. New regression `7d3d845` reproduced focus returning to the disabled Book button, and `c7abbb3` fixed it. | Verified after fix. The server remains authoritative for price and availability. |
| 12. My Bookings, historical total, eligibility, confirmation, error handling and restored inventory | [My Bookings](../frontend/src/pages/MyBookingsPage.tsx), [booking controls](../frontend/src/bookings/) | `4681f25` failed all 9 page tests and `a28278e` passed all 9. Component and browser checks verified cancelled state and restored inventory. | Verified. Optional history tabs were outside the implemented scope. |
| 13. Admin route and navigation, responsive management table, field validation, CRUD, add seats and permissions | [Admin page](../frontend/src/pages/AdminPage.tsx), [dialogs and table](../frontend/src/admin/), [guards](../frontend/src/auth/RouteGuards.tsx) | `69200ec` failed 13 of 14 component tests. `66094d3` passed all 14. New regression `167ec78` reproduced focus falling to the page body after deletion, and `3e0ee61` fixed it. | Verified after fix. The admin API and UI use the upcoming catalogue. |
| 14. All seven user journeys, isolated database, migrations, two restart checks and responsive/accessibility checks | [Browser runner](../backend/scripts/run_e2e.py), [journey tests](../frontend/e2e/journeys.spec.ts), [persistence test](../frontend/e2e/persistence.spec.ts) | `7dae6e0` added integration verification to existing features. `94067b7` reproduced the hero and table layout failures. `1126b04` passed the layout checks and both restart checks. Current run passed 6 journey scenarios and both restart checks. | Verified in Chromium at desktop, tablet and mobile widths. Other browsers and assistive technologies were not tested. |
| 15. Review backend, security, frontend, history, regressions and matrix | [Assessment traceability](requirement-traceability.md), [test evidence](test-report.md) | `054402b` replay failed four timestamp cases and one focus assertion. `f785bbb` passed 94 event tests and all 9 history UI tests. Current suite and build passed. | Verified within the documented audit scope. |
| 16. Reviewer-ready documentation, real screenshots, actual test report, unaltered AI histories and submission checks | [README](../README.md), [screenshots](screenshots/), [test report](test-report.md), [submission checklist](submission.md), [prompts](../prompts/) | Stage 16 verified the clean-clone setup and restored its draft bundle. Eight PNGs are tracked. At the time of the self-review, `prompts/` contained only `.gitkeep`. See the [current inventory](submission.md#conversation-inventory). | Documentation verified. Submission is incomplete. The draft predates this review. |

## Current rerun and history limits

- PostgreSQL backend, **215 passed**, with 691 of 708 executable lines and
  95 of 104 branches covered. Ruff lint and format passed. The existing
  Starlette HTTPX deprecation warning remains.
- Frontend, **62 passed**. ESLint, Prettier and production build passed.
- Playwright, **six journey scenarios and two restart checks passed** against
  a disposable PostgreSQL database. The browser asserted confirmation focus
  after booking, cancellation and admin deletion.
- Historical reruns used temporary Git snapshots with today's installed
  toolchains. They independently reproduce the listed RED or GREEN
  outcomes, but are not the original terminal logs. Some early REDs stopped
  at imports or fixture setup. Later verification tests and some same-commit
  additions do not have an individual historical RED. The history contains
  few separate REFACTOR commits. Review found no reason to rewrite it.
- Request-scoped SQLAlchemy sessions, single-transaction inventory writes,
  event-first locks, Decimal totals, parameter-bound search, Argon2id,
  server-side role checks and redacted validation errors were inspected.
  No application dependency removal or architectural change was needed.
  The Stage 16 audit reported two development-only npm advisories on
  Vitest and its mocker, including one critical advisory. The same report
  recorded zero npm production advisories. A Python dependency advisory
  scan and production deployment were outside the checks performed.

## Remaining manual actions

1. Provide complete original ChatGPT and Codex conversation exports or
   approved share links for every session, including this review, and any
   separate ImageGen session if used. Original exports are still unavailable
   in the repository. Keep the original format and apply only permitted
   redactions.
2. Complete the personal reflection under **My AI Usage** and confirm the
   assessment arrived before root commit `7de9492` on 12 December 2026 at
   16:15:45 IST. The actual receipt date and independent originality
   provenance remain unverified.
3. Approve the final submission route and regenerate the bundle or publish
   the public repository after committing the remaining materials. The PDF
   leaves the bundle upload URL as a placeholder. No submission was made.
