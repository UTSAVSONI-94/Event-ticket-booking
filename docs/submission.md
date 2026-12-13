# Submission checklist

| Assessment item | Status |
|---|---|
| New repository | The root commit is `7de9492`, dated 12 December 2026 at 16:15:45 IST. Confirm that the assessment arrived before this timestamp. |
| Required functionality | Verified locally. See the [requirement matrix](requirement-traceability.md). |
| TDD and co-authorship | The matrix records RED and GREEN commits and the historical exceptions. AI co-author formatting was checked across the local history. |
| README, screenshots and tests | Available in the [README](../README.md) and [test report](test-report.md). |
| AI reflection | The [My AI Usage](../README.md#my-ai-usage) draft covers observed assistance. The author still needs to add their personal reflection. |
| AI histories | Incomplete. One [user-provided ChatGPT share link](../prompts/share-links.md) is recorded pending verification. All ChatGPT planning, Codex development and verification, and any separate asset-generation sessions must be accounted for. |
| Submission link | Pending. Choose a public GitHub URL or the Git bundle route after reviewing and committing all required histories. The supplied PDF leaves the bundle upload URL as a placeholder. |

## Conversation histories

Provide original tool exports or accessible public share links for **every**
assessment chat, including ChatGPT planning and all Codex development and
verification chats. Include any separate ImageGen chat if one was used. If
a tool has neither an export nor a public share mechanism, provide a
complete copy labeled with the tool name as the assessment permits.

Keep each export in its original format, with only permitted redactions for
credentials, personal information and local file paths. The local Codex
runtime has internal session records. This stage did not establish a
complete, publication-ready set of original conversation exports. Review
the scope and contents of each intended export before adding it to Git.

## Repository or bundle handoff

Once the author has supplied the histories, completed the reflection and
confirmed receipt timing, commit the final materials and check the working
tree. For the public repository route, publish only after approval and
submit its URL. For the bundle route, start from the repository root and use a clean clone so
the bundle contains the submission branch and its history. This keeps
local Codex capture refs out of the bundle.

```sh
git status --short
git clone --no-local --single-branch --branch main . /path/outside/the/repository/evently-submission
cd /path/outside/the/repository/evently-submission
git bundle create "/path/outside/the/repository/Your Full Name.bundle" --all
git bundle verify "/path/outside/the/repository/Your Full Name.bundle"
```

Use the assessment portal or recruiter-provided upload location. Recreate
the bundle after any subsequent commit. A bundle contains committed history,
including the original AI materials once added.
