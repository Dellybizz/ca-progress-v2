# Phase 4.05 final-scope work

This follow-up is based on release-branch commit `344df63`. The existing
authorised PDF and JSON submission flow, immutable manifests, publication
outbox and finished staff screenshots are in the
[prior acceptance report](PUBLICATION-AUDIT-4.05.md).

## Legacy material

All 12 published Advanced Accounting and Corporate and Other Laws PDFs
remain listed in Resources. Their status is **awaiting externally prepared
structured submissions**. Phase 4.06 can handle the source-reviewed JSON
preparation separately. The existing dry-run findings and exact-file
evidence remain in the prior report. No unreliable Academic Repository,
Practice, Test, or weightage records were written for those PDFs.

## Calculation and scoring

- A supported internal choice is one equal-attemptable-mark alternative
  from a verified group of siblings. Nested choices use the same rule at
  each level. The calculator counts each printed leaf once for offered
  marks, excludes optional branches when calculating compulsory marks,
  and counts one branch per group for attemptable marks.
- A choice-bearing paper earns complete weightage coverage only after the
  same exact PDF and reviewed paper structure reconcile with all indexed
  questions. Missing leaf marks, unequal alternatives and undeclared
  content prevent complete coverage. Where the reviewed manifest cannot
  allocate individual choice marks, the containing question's offered
  marks contribute to the explicit mixed/unallocated category.
- The existing scheduled worker refreshes up to eight stored priority
  inputs per invocation. It reuses previously verified observations and
  the pinned rule revision, recomputes against active occurrences,
  relationships, coverage and applicability, and retains the previous
  score runs. A score becomes due after 24 hours. This is eventual
  refresh with a bounded queue, independent of a manual scoring run.

### Hand check

A synthetic nine-mark question has a compulsory three-mark subpart and
either of two six-mark branches. The first branch requires two marks,
then one of two four-mark subparts. The second branch is a single
six-mark question. Offered marks are 19, compulsory marks are 3 and
maximum attemptable marks are 9. If the source does not allocate the
alternatives by chapter, the 19 offered marks remain unallocated.
A duplicate version cannot count as an additional paper.

## Remaining completion gates

The current contract still needs paper-level selection rules beyond
one-of equal-mark sibling groups, verified per-branch syllabus allocation
where supplied, and independent diagram asset upload, integrity,
association and rendering. The strict frozen-paper schema currently
requires answer pins. A supported answerless timed mode with separate
unevaluated results remains open. A new representative production
submission and its later answer still require owner-authorised academic
inputs and a deployed candidate. These gates remain open under REL-028.

## Local verification

Seven focused marks and publication checks passed, including native
prepared ingestion, separate answer matching, priority refresh replay and
the actual weightage read model after a synthetic optional paper passed
the existing staff publication flow. The four-mark choose-one fixture
produced eight offered marks, four attemptable marks and zero compulsory
marks. Twenty-two local regression checks passed, including answer
embargo, owner-scoped release, upload authorisation and strict deadline
and response-locking behavior. Some marks cases are shared between the
two runs.

No production data or deployment was changed by this follow-up. Existing
[staff desktop and mobile screenshots](evidence-4-05/README.md) show the
baseline UI. The implementation remains incomplete under REL-028.

TypeScript and changed-file ESLint passed. Three additional Test Centre
and paper-builder checks passed. Next.js Webpack stopped with a Windows
EPERM while creating `.next/server/app/api/payments/quote`.
A read-only production count found six published PDFs in each subject
and zero exact-file matches in the academic repository for those twelve.

## Follow-up from 8db4950

The structured paper contract accepts disjoint choose-N groups of printed
top-level labels, anchored to a supplied instruction that must reconcile
with the PDF. Offered marks count all questions. Compulsory marks count
only unavoidable parts. The maximum attemptable total includes the N
largest eligible alternatives from each group. A PDF and JSON fixture
with unequal alternatives reconciles to 11 offered marks, 1 compulsory
mark and 9 maximum attemptable marks in the actual Resources read model.
The earlier equal-mark nested rule remains in place. The freeze gate
continues to exclude selection structures the strict engine cannot enforce.

Focused local tests exercised existing publication, delayed answers,
unequal choose-N marks, strict-session expiry, and time-triggered priority
refresh with a corrected document, a newly verified paper and a withdrawal.
The priority test checks active coverage and preservation of external
academic evidence. Refresh after a changed repetition relationship remains
unverified. No migration was required.

The prior Webpack directory-creation EPERM was not reproduced under a
clean install in this session. The fresh Windows installation stopped
earlier at EPERM on the local Capacitor package symlink. Reusing installed
dependencies by copying stopped with Windows error 112 (disk space).
GitHub's production release branch resolved to `344df63`, the direct
parent of the local baseline. Exact-commit CI, Worker size and deployed
health remain unverified for this candidate.

The owner deferred the new production submission and separate answer
publication. Acceptance remains open for diagram delivery, broader nested
selection and branch allocations, strict choice enforcement, unevaluated
timed originals, and the production build and release.
