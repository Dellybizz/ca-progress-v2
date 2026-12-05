# Phase 3.01 - Test Centre and examination navigation

Phase 3.01 is live. [Release 47038478480](https://github.com/Dellybizz/ca-progress-v2/actions/runs/47038478480) deployed commit `464a2b8` as build `8mg1Rbid4UCYLsJylzI_s`. Production smoke checks passed. Hosted signed-in verification remains open under REL-015.

## Implementation

The existing Practice route at `/practice/tests` now hosts a Test Centre dashboard and query-based views. Practice navigation adds an examination submenu inside Tests & Mocks. The global navigation, legacy `/tests` archive, `/tests/centre` catalogue and attempts, and existing Test APIs retain their URLs and ownership checks.

- Quick Tests list published chapter tests of up to 30 minutes. Multiple Chapter Tests list published subject tests with questions from more than one pinned chapter. Chapter Tests and Full Syllabus Mocks use the existing published catalogue. All four start through the existing exam endpoint.
- The PYQ and RTP/MTP entry points open the original paper shelves in Resources. Custom Tests opens the existing entitlement-gated revision generator. A configurable timed paper builder and timed launches from individual source papers are outside this package.
- Scheduled events and registration go through the existing Live Mocks interface. The dashboard selects the earliest future event for the chosen level and derives total marks from its pinned questions when available.
- Recovery links open an owned, unsubmitted, unexpired attempt. Recent results and My Results use submitted timed examinations. Test History links to the existing full attempt history and private archive.
- Tests taken counts submitted exam attempts across levels. Average and best are calculated over released objective scores with a positive pinned objective denominator, including zero scores. Private practice, missing denominators and embargoed live results do not contribute to score percentages. The selected level scopes the catalogue and schedule.

No API contract or database schema changed. The new read model returns display metadata only. Existing sign-in, attempt ownership, exam deadlines, grading and live release rules continue to govern testing.

## Verification

The 22-test focused suite passed. Its SQL fixture verifies student isolation, guest redaction, pinned marks, expiry, the scheduled event, catalogue filtering and live-score embargo. Existing regressions cover strict solutions, attempt deadlines, historical results and Practice. Changed-file lint and TypeScript were checked locally.

Chromium rendered the actual components with synthetic examination data and the Practice shell. Desktop and mobile checks covered light and dark themes, no horizontal overflow, guest empty states, the eight test-type links and keyboard disclosure. Visuals 3.01-A and 3.01-B informed the metric row, navy scheduled-exam card, two-column test types, result rows and indented Practice submenu. Long labels wrap at mobile width and the current level has its own accessible control.

- [Desktop light](centre-evidence/desktop-light-home.png) and [desktop dark](centre-evidence/desktop-dark-home.png)
- [Mobile light](centre-evidence/mobile-light-home.png) and [mobile dark](centre-evidence/mobile-dark-home.png)
- [Mobile navigation](centre-evidence/mobile-examination-navigation.png) and [guest state](centre-evidence/mobile-light-guest.png)

The signed-in hosted journey, real catalogue and scheduled mock fixtures remain to be checked under [REL-015](../release/PRE-RELEASE-CHECKLIST.md).

## Phase 3.02 - Test Builder and Examination Paper Selection

See the [builder implementation and verification](TEST-BUILDER.md). The local candidate is committed after focused checks. Hosted verification remains open under REL-016.

## Phase 3.03 - Strict examination engine

[State transitions, timing and recovery](STRICT-EXAMINATION.md). Signed-in hosted checks remain open under REL-017.

### Production release

[Run 47043885914](https://github.com/Dellybizz/ca-progress-v2/actions/runs/47043885914) deployed Phases 3.02 and 3.03 in commit `9ac2268`, applied migration `0122`, and passed production smoke checks. CI recorded 1,569 passes, one skip and zero failures. Signed-in checks remain open under REL-016 and REL-017.

## Phases 3.05 and 3.06 - Examination results and analytics

See [evaluation and release rules](EXAMINATION-RESULTS.md) and [analytics denominators](EXAMINATION-ANALYTICS.md). The local candidate includes migration 0124. Signed-in and scheduled-release verification remain pending under REL-019 and REL-020.

Local verification passed all 28 focused tests, including the Cloudflare-compatible database fixture, as well as TypeScript and changed-file ESLint. The local OpenNext build passed and the Worker dry run measured 3.690 MiB compressed against the unchanged 3.75 MiB gate. Chromium rendered the result, solution comparison, history and trend components with synthetic data at desktop and mobile widths. The captures informed the mobile heading width and dark-mode chart contrast.

### Production rollout

[Release 47101194297](https://github.com/Dellybizz/ca-progress-v2/actions/runs/47101194297) deployed `78721be8` as build `kcBhlnj_NTn7bLtuLXsYU`. CI passed 1,577 tests with one skip and zero failures. Migration 0124 is present with zero result-revision foreign-key violations. Live health, Test History and Test Performance responded successfully. Signed-in journeys remain under REL-019 and REL-020.

## Phase 3.07 - Scheduled examinations and standings

[Scheduling, entry and standings](LIVE-MOCKS.md). Hosted verification remains open under REL-021.

## Phase 3.08 - Integration and visual refinement

The integration branch fixes frozen marks at expiry, refines the exam player and improves results accessibility. [Implementation and verification report](PHASE-3-COMPLETION-REPORT.md). The release remains pending under REL-022.

## Inline answer writer

Digital written answers now open inside a compact panel for each answer part. New responses use a plain-text preset of the Notes editor engine. The attempt continues to own draft recovery, saving and deadline locks. See [Examination player](EXAMINATION-PLAYER.md).

## Upload-only answers

New Test Centre attempts accept answer-sheet uploads only. A manual submission requires an accepted file. Server deadlines still close attempts and retain accepted files. Existing attempts retain their original response mode. Practice offers Upload and Mark Done, and its question viewer still shows MCQ options and available solutions.
