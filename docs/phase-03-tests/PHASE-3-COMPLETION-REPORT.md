# Phase 3.08 examination integration report

**Acceptance verdict: incomplete.** This branch contains examination player, results accessibility and deadline-scoring fixes. It is based on the Phase 3.07 release at `88645cf`. The candidate has no production deployment.

## Changes and decisions

| Area | Change | Decision |
| --- | --- | --- |
| Strict expiry | Score a frozen paper item using its frozen mark value. The expiry regression uses different question-version and frozen-item marks. | Preserve the question version and answer key used for scoring, legacy fallback and existing closed-attempt locks. Stored historical scores stay as recorded. |
| Active player | Compact sticky deadline and connection panel, a persistent submission entry point and an expandable mobile question palette. Focusing the submission heading exposes confirmation to keyboard users. | Keep the same server deadline, existing Practice navigation, and existing component and theme tokens. |
| Save and navigation | Deduplicate concurrent Save & Next actions and stay on the current question if a newer draft arrives while the saved snapshot is in flight. | Keep recording and synchronising later edits through the existing revision queue. |
| Paper answering | Keep paper answer options readable and noninteractive. Suppress digital editors for paper-based modes. Show saved file counts or the self-assessment mode in the palette and confirmation. | The browser cannot infer how many physical-paper questions were answered. |
| Results and history | Give the scrolling marks table a labelled keyboard focus target. Improve focus outlines and wrap narrow result-history controls. | Preserve the existing independent, pending and self-assessed marks breakdown. |

The existing expiry query changes. API contracts, permissions, routes and migration schema are unchanged. No production questions, student records or result revisions were created or changed. See the [decision log](../phase-01-backend/DECISION-LOG.md).

## Verification

| Check | Evidence |
| --- | --- |
| Focused automated suite | 33 passed. Covers paper selection and exact marks, frozen scores on expiry, historical results, revision conflicts and ownership, answer access and storage policies, live embargo and standings, and existing Practice contracts. |
| TypeScript and lint | Typecheck and changed-file ESLint passed. |
| Full local test run | 1,552 passed, 20 failed and one skipped. The failures were in workflow and release assertions, ICAI sync, prepared PDF ingestion, login, payments and native packaging. The exact candidate requires a clean cloud CI run. |
| Production build | Both local Next webpack builds stopped with Windows EPERM while creating generated route directories, including a retry with a fresh output directory. OpenNext size and smoke gates remain pending. |
| Migration validation | Exam fixtures ran relevant migrations in SQLite, including the strict attempt locks. The retained D1 validation script stopped at Windows `spawnSync npx.cmd EINVAL`. A full D1 rehearsal remains pending. |
| Browser fixtures | Real Chromium renders of the app components with labelled synthetic examples. Browser assertions covered viewport overflow, timer presence, palette disclosure, confirmation focus, editor mount, upload listing, result disclosure and waiting-room rendering. These fixtures use stubbed transport or service data. |
| Security | Ordinary regressions checked ownership, active answers, private storage and the live release embargo in fixtures. Keep the comprehensive audit deferred. |

## Visual comparison

Desktop and mobile Chromium captures use 1440 px and 390 px widths. Both themes were exercised. The captures for Test Centre and paper preparation recheck the prior component fixture bundles. The exam player, recovery, results and series were rendered from source during this audit.

| Surface | Visual review and evidence |
| --- | --- |
| Test Centre | 3.01's metric row, navy event card and scoped navigation appear in the [desktop centre](integration-evidence/centre/desktop-light-home.png) and [mobile centre](integration-evidence/centre/mobile-dark-home.png). |
| Paper preparation | 3.02's grouped controls, original-paper cards and required acknowledgement are visible in the [builder](integration-evidence/builder/desktop-light-builder.png), [PYQ selection](integration-evidence/builder/mobile-dark-paper.png) and [instructions](integration-evidence/builder/desktop-light-instructions.png). |
| Timing and recovery | 3.03 and 3.08 place time and save state prominently. The active panel was compressed to leave more room for questions. See [desktop connected](integration-evidence/recovery/desktop-light-connected.png) and [mobile offline](integration-evidence/recovery/mobile-dark-offline.png). |
| Question and answer workspace | 3.04 and 3.08 call for a desktop side palette and a compact mobile workspace. The mobile palette now collapses. See [desktop MCQ](integration-evidence/desktop-light-objective.png), [mobile MCQ](integration-evidence/mobile-dark-objective.png), [descriptive editor](integration-evidence/desktop-light-written.png), [handwritten mode](integration-evidence/mobile-dark-upload.png), and [submission confirmation](integration-evidence/mobile-confirmation.png). The handwritten capture shows a synthetic PDF entry rather than a production upload or a multi-page preview. |
| Evaluation and analytics | Metric cards, question-wise rows and a separate answer comparison preserve the results hierarchy. See [question-wise results](integration-evidence/results/desktop-light-result.png), [mobile results](integration-evidence/results/mobile-dark-result.png), [analytics](integration-evidence/results/desktop-light-performance.png) and [history](integration-evidence/results/mobile-dark-history.png). |
| Live mocks | The 3.07 date tiles, series grouping, countdown and ranking hierarchy appear in the [series](integration-evidence/live/desktop-light-series.png), [waiting room](integration-evidence/live/desktop-light-waiting.png) and [mobile standings](integration-evidence/live/mobile-dark-results.png). |

## Remaining release gates

Run the signed-in journeys end to end with two isolated student accounts, approved frozen papers, private upload fixtures and an authorised faculty reviewer. Test custom chapter and full mock launch, original paper fidelity, physical-mode completion, interrupted exam and upload recovery, simultaneous saves and strict expiry, late verified answer intake, delayed release, reviewed standings corrections and targeted Practice revision. Verify the deployed route and native app separately. Digital enforcement of original paper internal choices remains outstanding. The complete section-navigation and multi-page attachment flows were not verified in a hosted session. Record keyboard and assistive-technology coverage on the signed-in surfaces.

Run exact-SHA cloud build, local/staged D1 migration rehearsal and ordinary security checks before considering deployment. Keep comprehensive website security under the existing deferred requirements. Owner approval and technical acceptance are separate. See [REL-022](../release/PRE-RELEASE-CHECKLIST.md).
