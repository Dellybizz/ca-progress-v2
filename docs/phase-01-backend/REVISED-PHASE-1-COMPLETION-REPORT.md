# Revised Phase 1 backend verification

R4 implementation baseline: `de248dbe0ef0bddb4455ed2770252b192f053697` on `feat/academic-r4`, after R1 `3f9d7d3`, R2 `3b32250`, and R3 `fc5c83b`.

## Implementation and corrections

- The permanent [content rules](../academic-content/CONTENT-CREATION-RULES.md), [filenames](../academic-content/PDF-NAMING-CONVENTIONS.md), [upload contract](../academic-content/UPLOAD-CONTRACT.md), [answer rules](../academic-content/ANSWER-MANAGEMENT-RULES.md), [prepared ingestion](../academic-content/PREPARED-PDF-INGESTION.md), [answer API](../academic-content/PREPARED-ANSWER-WORKFLOW.md), and [release checklist](../release/PRE-RELEASE-CHECKLIST.md) are versioned repository files. [AGENTS.md](../../AGENTS.md) links the permanent instructions.
- Practice selection now prefers a verified complete answer over a newer partial answer or reference-only record. A pinned prepared answer's text is gated by the source PDF's current rights. Independent legacy answers without file pins retain their normal path.
- Matching reads the approved question extraction for the exact occurrence's file edition. It avoids matching a historical occurrence against differing text from the newest file.
- New structured test freezes require the existing verified complete answer pins, keys or rubrics, and authorized backing files. Earlier frozen and historical IDs remain pinned. The historical test fixture initially failed because it created a new structured freeze without a rubric. The fixture now supplies an explicit reviewed rubric. The gate remains enabled.
- The pilot's initial applicability assertion failed because an applicable decision lacked the required reviewed answer ID. The fixture now publishes the reviewed answer before making that decision. No applicability control was relaxed.
- Removed a tracked plain-text `node_modules` pointer left in the repository. Real dependency directories remain ignored.

## Files and contract

| Area | R4 changes |
|---|---|
| `lib/academic/question-bank/service.mjs` | Answer selection and live source-rights enforcement under the existing API and embargo. |
| `lib/academic/answers/service.mjs` | Occurrence-edition-pinned answer matching. |
| `d1/migrations/0117_answer_repository.sql` | Extends the still-unreleased migration's new-freeze guard. Existing R3 answer artifact pins and missing-answer tasks remain additive. No production SQL was run. |
| `tests/` | End-to-end native PDF pilot extension, applicability fixture rubric, and migration registration in the relevant fixture suites. |
| `docs/phase-01-backend/` and `docs/release/` | This report, phase status, decision log and outstanding release gate. |

R4 changes the behavior of the existing question-bank and pipeline operations. R2/R3 introduced prepared discovery, PDF upload, boundary/status/handoff reads, answer matching, missing-answer queue and coverage, answer registration, and exact answer/document/page references. See the linked contracts for authenticated requests. R4 adds no new routes and no student interface.

## Pilot and academic limits

Verification used original synthetic PDFs and isolated SQLite and object-store fixtures. These exercised independent question and answer registrations, invalid metadata and range checks, upload idempotency, cover/watermark exclusion, appended and embedded original exclusion, nested numbers, marks, financial line values and formulas, MCQ ordering, multi-page continuation, reference provenance, blocked approval on an empty selected page, retry/lease handling, and refusal of a truncated upload without moving the source pointer. The combined workflow covered approved Question Bank handoff, verified occurrence count, a partial answer, queue retrieval, a complete answer, source and page resolution, a corrected edition, a historical test pin, and rights withdrawal. Separate regression suites covered exact repetitions/variants, taxonomy, applicability, scoring contracts, auth, isolation boundaries, storage and strict exams. The native reader still requires an academic reviewer to reconstruct complex tables or inspect figures where necessary.

No actual ICAI paper or public material was published in R4. Representative real rewritten PDFs still need page-by-page visual comparison with authorized originals, source and marks checks, reproduction/adaptation permission, and answer review. The complete library has not been prepared or verified. Raster OCR of original ICAI papers is optional for the revised intake; the final signed-in security audit remains deferred.

## Verification results

- Focused regression run: 31 passed, zero failed, one optional Cloudflare-compatible test skipped. Prepared-ingestion selection: 6 passed, zero failed. Follow-up rights and historical pin checks also passed.
- Type checking completed with the companion workspace's cached dependencies. A clean offline `npm ci` failed because this Windows environment denied creation of a local package symlink. The legacy Python extraction dependency could not be installed, so that native/OCR suite remains unverified here.
- Git diff whitespace checks passed.

- `npm run lint` passed. The full `npm test` attempt built the native shell and ran tests, but emitted failures and ended without a final summary. It is not a passing release run.
- Both `npm run cf:build` attempts failed in the Next.js generated output tree with Windows `EPERM` during directory creation. The retry failed at `.next/server/app/api/v1/account`. No Worker package or size-gate result was produced.

## Deployment and Phase 2 gate

The existing production baseline responded healthy and rejected an unauthenticated academic pipeline request with HTTP 401. Cloudflare showed version `fd4ca992-b2b7-427a-9f00-eb1f05684ef7` at 100% traffic on deployment `a40cc057-1eb3-41d6-bfa8-585d9848fd23`, with build ID `JnsBPCb4uQIOlWNoLL9Aa`. These checks refer to the existing release. R4 was not deployed and migration 0117 was not applied in production. The GitHub push dry run was blocked by Windows credential-helper authentication.

The local synthetic lifecycle passed. The Phase 2 readiness gate stays open pending a clean CI run and Worker size check, verification of migration 0117 in an isolated environment, authorized hosted smoke verification, and recording the scope and outcome of the representative real-PDF pilot. Development deployment and final public release have separate acceptance conditions. See REL-004 through REL-006 and PUB-001 in the [release checklist](../release/PRE-RELEASE-CHECKLIST.md).
