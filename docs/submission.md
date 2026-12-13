# Submission checklist

Stage 18 audit, 13 December 2026 (IST). Final application checks ran
against `f5a8227`. The packaging changes affect documentation only.

| Mandatory requirement | Status | Evidence or exact action needed |
|---|---|---|
| Required backend and frontend functionality | PASS | The [traceability matrix](requirement-traceability.md) maps the requirements to implementation and tests. The [test report](test-report.md) records the final suites and the earlier full-stack journeys. |
| README project, architecture, setup, API and testing documentation | PASS | These sections and the screenshot references are present in the [README](../README.md). The personal reflection has its own checklist entry. |
| Reproducible local setup | PASS | The [test report](test-report.md#clean-clone-verification) records the earlier clean-clone setup with locked dependencies, migrations, API and frontend smoke checks and Playwright. Stage 16.1 used the existing local checkout. |
| Actual application screenshots | PASS | Eight tracked PNG browser captures under [screenshots](screenshots/) are linked from the [README](../README.md#application-screenshots). Commit `46286ea` added the captures from the running stack. |
| Actual test reports | PASS | The [test report](test-report.md) contains the earlier runs. The [Stage 18 results](#stage-18-verification) record the final rerun. |
| Requirement traceability | PASS | The [traceability matrix](requirement-traceability.md) links assessment requirements to code, tests and Git evidence. |
| Personal reflection in My AI Usage | PASS | The [README](../README.md#my-ai-usage) includes the author-provided reflection and retains the factual record of AI use, including ImageGen attribution. |
| Original AI conversation histories | PENDING | [prompts/](../prompts/) contains two supplied ChatGPT links to overlapping snapshots and no exports. See the inventory below for the missing evidence. |
| AI co-author trailers and meaningful commits | PASS | All 59 baseline commits through `f5a8227` carry the required Codex trailer with the prescribed spacing. The bundle restore check also validates the trailer on the packaging commit. ChatGPT is also credited on `a2fc245` and ImageGen on `d526a3d`. |
| Genuine test-driven Git history | PASS | Examples include booking `97c477e` → `803e6f1` and admin focus `167ec78` → `3e0ee61`. The [historical replays](stage-self-review.md) document early setup failures, later verification tests and limited separate refactoring commits. |
| Absence of committed secrets | PASS | The Stage 18 scan found no matches for the local signing key, high-confidence token and private-key signatures, hosted database credentials, or tracked real dotenv files. A reserved example hostname appeared in a database-isolation test fixture. The conversation privacy review remains separate. |
| Fresh repository after assessment receipt | PASS | The author supplied the original Incubyte Hiring Team email. Gmail displayed **Thursday, 10 December 2026 at 10:12 PM** without a numeric offset. Interpreting the display time as IST, the first commit at **12 December 2026 at 16:15:45 IST** followed it by 42 hours, 3 minutes and 45 seconds. The single root commit is `7de94928470e0361ce9f992cbd533a45e68daaf3`. |
| Original implementation | PASS | The local repository records an incremental implementation from a test-only root. The audit assessed local Git evidence for provenance. |
| Git bundle submission | PENDING | The private GitHub deployment repository stays private. Prepare and verify the bundle from a clean clone of the assessment history. Upload it only after the remaining evidence is complete and the author approves submission. |

## Conversation inventory

| Session or evidence | Status | Action needed |
|---|---|---|
| Supplied ChatGPT planning links | PASS | Both [supplied links](../prompts/share-links.md) rendered “Build event ticket booking system” in fresh, signed-out Chromium sessions. The second contains the full visible text of the first plus additional text, after normalizing whitespace. |
| Complete ChatGPT planning and stage-prompt history | PENDING | Confirm that the supplied chat covers all ChatGPT planning and stage-prompt sessions, or supply the other original exports or valid links. |
| Codex implementation, debugging and verification | PENDING | Supply the original exports or valid share links for each assessment session, including documentation and Stage 16.1. The tracked files contain no complete Codex export. The current chat and the separate Stage 16.1 documentation chat must be accounted for. Verify any other assessment sessions against the author's inventory. |
| ImageGen discovery photo | PENDING | Confirm whether the asset was generated in an already listed chat. If generated in a separate session, supply its original export or valid share link. |
| Sensitive information in conversation histories | PENDING | Both supplied snapshots had no matches for common key or token signatures or credential assignments. The scan flagged the same local user-path pattern in both. Review the path and confirm it is intended for disclosure, or supply assessment-permitted evidence with the path redacted. Review any remaining sessions when supplied. The deployment conversation includes database passwords that were reset before live deployment. Redact those credentials from any copy provided to the reviewer. |

Keep original conversations in the supplied formats. This continuing Codex
chat covers the implementation and deployment in one history. Include it once
through the final handoff and include any other assessment chats used. Before
sharing an export or link, redact the database credentials posted during
deployment. The assessment also permits redaction of personal information and
local paths. Verify that a signed-out reviewer can open share links.

## Stage 18 verification

| Check | Observed result |
|---|---|
| Backend | 215 Pytest cases passed against dedicated local PostgreSQL. Ruff lint and format checks passed. |
| Backend coverage | 97.60% lines (691/708), 91.35% branches (95/104), 96.80% combined. |
| Frontend | 62 Vitest cases passed. ESLint, Prettier and the production build passed. |
| Browser integration | Six journeys and two database persistence checks passed with isolated local PostgreSQL, including restart of FastAPI and restart of the PostgreSQL container. |
| Live frontend and API | Frontend root and `/login` returned HTTP 200. Render `/health` returned HTTP 200 with `{"status":"ok"}`. |
| Production CORS and database | The Vercel origin passed preflight and an unrelated origin was denied. A live login with an unknown synthetic address returned the expected HTTP 401 through the database-backed route. A separate Neon query confirmed Alembic revision `0001`, retained cancelled booking history and zero application admins. The checks created no live records. |
| Credentials | No new rotation was performed. The live checks confirm connectivity using the replacement credentials installed during deployment. The complete AI export was unavailable for a final redaction scan. |

The backend suite emitted the existing Starlette TestClient deprecation warning
for HTTPX. The browser runner provisioned and removed its own disposable local
Compose project. Commands ran with the project's locked dependencies.

## Git bundle handoff

After committing the remaining evidence, create the bundle from a fresh clone
of the local assessment branch so editor and tooling refs stay outside it.
Substitute your full name in the output path.

```sh
git status --short
git clone --no-local --single-branch --branch main . /path/to/bundle-source
git -C /path/to/bundle-source bundle create "/path/to/Your Full Name.bundle" --all
git -C /path/to/bundle-source bundle verify "/path/to/Your Full Name.bundle"
git clone "/path/to/Your Full Name.bundle" /path/to/bundle-restore-check
```

Check that the restored revision contains the approved histories and the live
links below. Use the [submission form supplied in the Incubyte email](https://forms.gle/DJWQJkLJSkimkq5RA) after the author approves upload. The email lists the deadline as **13 December 2026 at 10:00 PM IST**.

## Deployment

| Check | Status | Evidence or action needed |
|---|---|---|
| Production configuration preparation | PASS | Checked in the Vercel SPA rewrite and documented Render, Neon, HTTPS, environment settings, migrations and admin bootstrap. See the [deployment guide](deployment.md). |
| Hosting and source access | PASS | Vercel Hobby, Render Free and Neon Free were used for the deployment. The existing private GitHub repository was authorized as the source, and deployment used `evently-deploy`. |
| Live verification and URLs | PASS | [Frontend](https://event-ticket-booking-frontend-iota.vercel.app/) and [API health](https://evently-ticket-api.onrender.com/health) verified. See the [observed results](deployment.md#live-verification-results). |
| Original AI conversations | PENDING FOR SUBMISSION | Include this continuing chat once in the final history inventory, along with other assessment chats used. The assessment receipt timing was verified from the author-provided email. |
| Final submission | PENDING | The source repository remains private. No public repository or Git bundle was submitted. |
