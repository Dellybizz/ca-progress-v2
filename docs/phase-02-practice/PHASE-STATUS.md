# Phase 2.01 Practice architecture and navigation

## Implementation and decisions

- `/practice` adds a personalised overview and a Practice menu. The global navigation replaces its Tests entry with Practice. Legacy `/tests`, `/tests/centre` and `/resources/practice` continue to resolve.
- The Practice Question Bank mounts the existing bank. Tests & Mocks links to both existing Test entry points. Smart Practice links to existing Exam Intelligence and the owner-scoped revision list.
- Overview counts use accepted Practice submissions, verified unassisted MCQ evaluations and the existing revision rules. The streak uses local calendar days. Subject progress represents completed syllabus chapters. The resume card links to the next unanswered published item in an owned, open Practice session with recorded start evidence. Empty or unavailable states have no invented metrics.
- My Practice Notes lists existing owned question-linked notes and opens the original Notes editor. A structured question links to its filtered Notes list. Editing and persistence enhancements remain assigned to 2.03 and 2.06.
- Practice retains the app shell and theme tokens. A workspace rail on desktop and scrollable section links on smaller screens provide the hierarchy from the references. Subject rows retain progress bars where chapter counts are available. The dark blue resume card and two-column cards follow the supplied compositions. Existing brand colours apply to other controls.
- No schema change. No Test engine or answer-policy change. Deployed R1–R4 baseline `75f2c78` used for integration. Real-material verification and the final signed-in security audit remain on the [release checklist](../release/PRE-RELEASE-CHECKLIST.md).

## Verification and gate

Focused navigation, Practice, strict Test and analytics checks passed (14 tests). Type checking and lint passed during development. Actual Practice components were rendered with labelled synthetic data and captured in Chromium at 1440, 768 and 390 pixels in light and dark themes. All six viewport checks passed without document-level horizontal overflow. Compare these frames with the owner references for hierarchy, panel composition, spacing, progress rows and responsive navigation. Production can be verified via the GitHub Actions release and guest/route smoke; the synthetic visual fixture does not verify a production student account.

Phase 2.02 remains a separate owner-assigned package.

## Production verification

Release commit `8075d832b6afbe0bf15b86e87422dd7f87f422d1` passed [GitHub Actions run 46858544622](https://github.com/Dellybizz/ca-progress-v2/actions/runs/46858544622). The two Practice routes were added to the existing route inventory and mobile adaptation map after those gates exposed missing entries. Production build `INJW2pt3-RHYyEOMLj_2e` returned HTTP 200 for Practice, its question and test destinations, the legacy Test pages and health. CI reported 1,560 passing tests, one skipped and zero failures. Type check, lint, Worker build and the production smoke step passed.

Live guest-session captures were reviewed at desktop and mobile widths in both themes. The four metrics, blue empty/resume panel, workspace cards, quick actions and subject rows follow the visual hierarchy of the references. The desktop section rail becomes locally scrollable section navigation on mobile. The existing application shell and bottom-tab layout are retained. Where student activity or rankings are unavailable, the UI shows measured zeroes, unavailable values or available shortcuts. No authenticated student-specific production evidence is claimed. Final cross-account validation is tracked as REL-007.

## Phase 2.02 — Question Bank and advanced filters

Implemented the [Question Bank and session selection](QUESTION-BANK.md) under the existing Practice route. Search uses published question text and returns answer readiness labels only. Combined taxonomy, source, series, format, marks, classification, applicability, answer and owned activity filters use central academic records. Counts and pages share the same matching query. The builder saves the chosen question revision and direct verified occurrence on existing Practice items. It does not start a timed or interactive player.

Migration 0118 was exercised locally. It adds an immutable optional occurrence pin and an owner-scoped idempotency key, while leaving previous sessions valid. Phase 2.02 has no production deployment or migration. The signed-in journey and deployed migration checks are tracked under REL-008. Phase 2.03 remains outside this package.

Verification passed 21 focused tests, route type generation, TypeScript, targeted ESLint and the Git whitespace check. Local captures were reviewed at 1440px and 390px in light and dark themes. The visual pass tightened the disclosure header and kept advanced filters collapsed on initial results so the builder and results stay within reach. Captures use synthetic data from the integration fixture. Existing hosted tests and authentication were not exercised in this package.

### Phase 2.02 production rollout

The owner authorized deployment after local acceptance. [Release run 46864429382](https://github.com/Dellybizz/ca-progress-v2/actions/runs/46864429382) deployed commit `ebdb527173d796feb4209849713b9d0a5e140e28` as build `hO1cV8wbhbWPhW21GAtlk`. CI passed 1,561 tests, with zero failures and one skip. Production migration 0118 is present and its two affected Practice tables reported zero foreign-key violations.

Live anonymous smoke checks verified the Question Bank, subject filtering, an empty search, unavailable saved-selection handling, Practice Tests & Mocks, the legacy Test Centre and health. The live catalogue returned one matching published question. Signed-in saved-session and cross-account staging checks under REL-008 remain deferred.

## Phase 2.03 — Universal question player

Implemented the [Practice player and written answer workspace](PRACTICE-PLAYER.md). Additive migration 0119 passed local fixture migration and foreign-key checks. The player retains pinned questions and occurrences, separates submissions and reveal from self-reported completion, and reuses Notes autosave and private file transfers.

Local verification used synthetic questions. Production rollout, authenticated Notes persistence and full private upload browser checks remain pending under REL-009.

### Phase 2.03 production rollout

Owner-authorized [release run 46868369777](https://github.com/Dellybizz/ca-progress-v2/actions/runs/46868369777) deployed commit `95ab67c00faca2d4b32401ddbcf0d8bbe446a73a` as build `VK0GgvNOinIDUnhv-WBpK`. CI passed 1,563 tests with one skip and zero failures. Migration 0119 is present and foreign-key checks returned zero violations across all three new player tables.

Live checks returned HTTP 200 for Practice, Question Bank, Tests & Mocks, legacy Test Centre and health. The new session route showed its sign-in gate and the player write endpoint returned HTTP 401 for an unauthenticated request. Signed-in Notes autosave, private upload and camera verification remain pending under REL-009.

The native session-save POST fix was built and deployed by [release run 46871146494](https://github.com/Dellybizz/ca-progress-v2/actions/runs/46871146494) at `149f0cc`.

## Phase 2.04 - Verified solutions and optional self-assessment

Implemented [solution reveal, personal-work comparison and optional self-assessment](SOLUTIONS-AND-SELF-ASSESSMENT.md). Local verification passed 21 focused tests with one Cloudflare-compatible integration case skipped. Chromium fixture checks passed at 1440px and 390px in light and dark themes. Migration 0120 and the changes are prepared for deployment. Signed-in staging and production verification remain pending under REL-010.

### Phase 2.04 production rollout

[Release run 46875763124](https://github.com/Dellybizz/ca-progress-v2/actions/runs/46875763124) deployed commit `750b192` as build `ah3slZrsbfS0Q0RQPZeDl`. It passed 1,564 tests with zero failures and one skip. Migration 0120 is present and the assessment table returned no foreign-key violations. An explicit retained-migration ledger entry corrected the first run's pre-deployment test failure.

The release includes the eligible count, explicit Independent Practice submit action and recovery link for the latest owned active session. Fixture checks covered owner isolation and the native POST redirect. Live checks passed for the Question Bank, Test Centre, health and guest POST sign-in redirect. Signed-in live player and private-file verification remain pending under REL-010.

## Phase 2.05 - Smart Practice and Question Insights

Implemented the [Smart Practice categories and reviewed Question Insights](SMART-PRACTICE.md). Twenty-three focused tests and desktop/mobile Chromium checks passed. Signed-in staging checks remain open under REL-011. Production rollout verified below.

### Phase 2.05 production rollout

[Release run 46884698606](https://github.com/Dellybizz/ca-progress-v2/actions/runs/46884698606) deployed commit `e32a82f`, build `XEgz4s6beRX-nZ6a1Bzrt`. CI passed lint, the Worker checks and 1,564 tests with zero failures and one skip. The preceding release stopped before deployment because the new route needed an entry in the mobile decision registry. Production GETs returned HTTP 200 for Smart Practice with all 13 categories, the Question Bank and a linked published Question Insights page. Signed-in staging verification remains under REL-011.

## Phase 2.06 - Personal Practice workspace

Implemented [My Practice Notes, private work and session persistence](PERSONAL-WORKSPACE.md). Local SQL, transfer, offline sync and Chromium fixture checks cover the updated paths. Production deployment and signed-in staging checks are pending.

## Phase 2.07 - Revision, Mistake Book and Practice Performance

Implemented [Practice Performance, revision scheduling and Mistake Book](PRACTICE-PERFORMANCE.md). Signed-in staging checks remain open under REL-013.

## Phase 2.08 - Practice integration and visual verification

Implemented the integration fixes and recorded the [Phase 2 completion report](PHASE-2-COMPLETION-REPORT.md). The cloud build and signed-in release checks remain open under REL-014.

## Phase 2 production status

Phases 2.01–2.08 are live. [Production release 46933689587](https://github.com/Dellybizz/ca-progress-v2/actions/runs/46933689587) deployed `1799cb5` as build `4-lzwj_6Vre-Og3Rd-n93`. CI recorded 1,564 passing tests, one skip and zero failures. The production smoke checks passed. Signed-in verification and installed-device checks remain open under REL-014.
