# Submission checklist

Stage 16.1 audit, 13 December 2026 (IST). Application verification was run
against `842988e`. The Stage 16.1 changes are documentation only.

| Mandatory requirement | Status | Evidence or exact action needed |
|---|---|---|
| Required backend and frontend functionality | PASS | The [traceability matrix](requirement-traceability.md) maps the requirements to implementation and tests. The [test report](test-report.md) records the final suites and the earlier full-stack journeys. |
| README project, architecture, setup, API and testing documentation | PASS | These sections and the screenshot references are present in the [README](../README.md). The personal reflection has its own checklist entry. |
| Reproducible local setup | PASS | The [test report](test-report.md#clean-clone-verification) records the earlier clean-clone setup with locked dependencies, migrations, API and frontend smoke checks and Playwright. Stage 16.1 used the existing local checkout. |
| Actual application screenshots | PASS | Eight tracked PNG browser captures under [screenshots](screenshots/) are linked from the [README](../README.md#application-screenshots). Commit `46286ea` added the captures from the running stack. |
| Actual test reports | PASS | The [test report](test-report.md) records Stage 16.1 Pytest, Vitest and production build results and distinguishes them from the earlier Playwright results. |
| Requirement traceability | PASS | The [traceability matrix](requirement-traceability.md) links assessment requirements to code, tests and Git evidence. |
| Personal reflection in My AI Usage | PASS | The [README](../README.md#my-ai-usage) includes the author-provided reflection and retains the factual record of AI use, including ImageGen attribution. |
| Original AI conversation histories | PENDING | [prompts/](../prompts/) contains two supplied ChatGPT links to overlapping snapshots and no exports. See the inventory below for the missing evidence. |
| AI co-author trailers and meaningful commits | PASS | All 53 commits through `842988e` carry the required Codex trailer with the prescribed spacing. ChatGPT is also credited on `a2fc245` and ImageGen on `d526a3d`. |
| Genuine test-driven Git history | PASS | Examples include booking `97c477e` → `803e6f1` and admin focus `167ec78` → `3e0ee61`. The [historical replays](stage-self-review.md) document early setup failures, later verification tests and limited separate refactoring commits. |
| Absence of committed secrets | PASS | A scan of 244 unique blobs across all 53 commits on `main` through `842988e` found no current local signing key, real `.env` or `.env.local` paths, or matching private-key and common token signatures. The real root and frontend `.env` paths are ignored. The conversation privacy review is tracked below. |
| Fresh repository after assessment receipt | PENDING | The single root commit is `7de94928470e0361ce9f992cbd533a45e68daaf3`. Its author and committer timestamps are both 12 December 2026 at 16:15:45 IST. Confirm the assessment receipt date, time and timezone so both can be ordered, particularly if received on the same day. |
| Original implementation | PASS | The local repository records an incremental implementation from a test-only root. The audit assessed local Git evidence for provenance. |
| Git bundle submission | PENDING | The private GitHub deployment repository stays private. Prepare and verify the bundle from a clean clone of the assessment history. Upload it only after the remaining evidence is complete and the author approves submission. |

## Conversation inventory

| Session or evidence | Status | Action needed |
|---|---|---|
| Supplied ChatGPT planning links | PASS | Both [supplied links](../prompts/share-links.md) rendered “Build event ticket booking system” in fresh, signed-out Chromium sessions. The second contains the full visible text of the first plus additional text, after normalizing whitespace. |
| Complete ChatGPT planning and stage-prompt history | PENDING | Confirm that the supplied chat covers all ChatGPT planning and stage-prompt sessions, or supply the other original exports or valid links. |
| Codex implementation, debugging and verification | PENDING | Supply the original exports or valid share links for each assessment session, including documentation and Stage 16.1. The tracked files contain no such exports or links. The exact session count requires the author's inventory. |
| ImageGen discovery photo | PENDING | Confirm whether the asset was generated in an already listed chat. If generated in a separate session, supply its original export or valid share link. |
| Sensitive information in conversation histories | PENDING | Both supplied snapshots had no matches for common key or token signatures or credential assignments. The scan flagged the same local user-path pattern in both. Review the path and confirm it is intended for disclosure, or supply assessment-permitted evidence with the path redacted. Review any remaining sessions when supplied. |

Keep original conversations in the supplied formats. This continuing Codex
chat covers the implementation and deployment in one history. Include it once
through the final handoff and include any other assessment chats used. Before
sharing an export or link, redact the database credentials posted during
deployment. The assessment also permits redaction of personal information and
local paths. Verify that a signed-out reviewer can open share links.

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
links below. The assessment PDF leaves the upload URL as a placeholder. Use
the submission channel supplied by Incubyte once the author approves upload.

## Deployment

| Check | Status | Evidence or action needed |
|---|---|---|
| Production configuration preparation | PASS | Checked in the Vercel SPA rewrite and documented Render, Neon, HTTPS, environment settings, migrations and admin bootstrap. See the [deployment guide](deployment.md). |
| Hosting and source access | PASS | Vercel Hobby, Render Free and Neon Free were used for the deployment. The existing private GitHub repository was authorized as the source, and deployment used `evently-deploy`. |
| Live verification and URLs | PASS | [Frontend](https://event-ticket-booking-frontend-iota.vercel.app/) and [API health](https://evently-ticket-api.onrender.com/health) verified. See the [observed results](deployment.md#live-verification-results). |
| Original AI conversations and assessment receipt | PENDING FOR SUBMISSION | Include this continuing chat once in the final history inventory, along with other assessment chats used. Confirm the receipt timestamp before submitting. |
| Final submission | PENDING | The source repository remains private. No public repository or Git bundle was submitted. |
