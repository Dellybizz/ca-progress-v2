# Unified Practice

The six submitted policies are stored unchanged under `lib/academic/assessment/policies`. They are versioned with the code rather than entered as questions or uploaded as student resources.

The preview is gated by the server setting `CA_UNIFIED_PRACTICE=1`. It switches the Practice entry page to the new setup. The existing authenticated `POST /api/academic/unified-practice` endpoint handles Start. The production configuration enables the setup. Full Subject starts only when a reviewed paper passes the format checks.

## Chapter and Custom preview

The backend reads the student's target and resolves the subject and chapters against the published taxonomy. It queries the published question bank for applicable questions with positive marks and verified complete answers and marking evidence. It uses the existing family and relationship checks and keeps structured questions intact. Questions with internal choices are deferred until the generator can evaluate the valid routes.

Chapter uses 25 marks and 45 minutes. Custom uses one or more chapters, 5–100 whole marks, and 10–180 whole minutes. Every chosen chapter contributes a question. The seed controls the candidate order and the engine samples exact-total papers, preferring the paper closest to the 60% PYQ, 25% RTP, and 15% MTP source targets by marks. Those targets are soft. Only available, eligible candidates are used. Existing applicable priority scores contribute to the ordering. External preview chapter weights are not applied.

The existing strict engine freezes question revisions, occurrence IDs, approved answer IDs, policy version and seed. Start opens the existing handwritten examination player. A repeated request for the same student and selection uses the same frozen paper and attempt.

## Remaining Full Subject work

A Full Subject route needs a verified, versioned syllabus and examination blueprint, a matching choice-normalized ledger, and sufficient eligible candidate groups. It must preserve the printed and attemptable totals, official instructions, question formats, sections and valid choice routes. The preview policy files alone cannot provide those production approvals. The current Full Subject path starts a verified original paper for the target attempt when available. Generated Full Subject papers remain a release requirement.

## Verification

Run `node --test tests/unified-practice-selection.test.mjs tests/exam-builder-phase-3-02.test.mjs tests/practice-bank-phase-2-02.test.mjs` and the TypeScript check. Complete the authenticated staging and production checks in the release checklist before opening the new entry point to students.
