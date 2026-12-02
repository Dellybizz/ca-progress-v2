# Phase 2.07 — Revision, Mistake Book and Practice Performance

The signed-in Practice workspace exposes My Revision, Mistake Book and Practice Performance. My Progress links to the same report. Reports read owner-scoped Practice records, pinned question revisions, canonical activity and the existing Notes and attachment associations. Strict Test answer release stays in the existing player and answer resolver.

## Metric definitions

| Metric | Denominator or counting unit |
| --- | --- |
| Viewed, completed, solution revealed, reviewed | Distinct master questions with the corresponding Practice evidence. Completion accepts a submitted response or Mark as Done. |
| Submitted attempts | Accepted canonical Practice submissions, once per persisted response. |
| Objectively evaluated responses and accuracy | Verified, unassisted objective-key responses. Accuracy divides correct responses by evaluated responses. First and repeated cohorts use the first accepted submission of the pinned master and revision across Practice sessions. |
| Self-assessed written questions | Distinct written questions with a saved rating, marks or confidence. Self-awarded marks remain in self-assessment. |
| Typed and handwritten work | Distinct questions with an owned nonempty linked note or an available private attachment, respectively. Work may be saved before submission. |
| Completion breakdown | Each completed master appears once, assigned to objective evaluation, then self-assessment, then completion without evaluation. |
| Weekly trend | Correct divided by evaluated objective responses, grouped into UTC weeks. Fewer than two populated weeks show an insufficient-data state. |
| Measured active time | Accepted nonoverlapping Practice samples. Explicit timer stops emit bounded samples of up to five minutes. Unsampled and long-running intervals are excluded. |
| Subject and chapter | Unique completion uses the newest observed pin. Objective outcomes use the subject and chapter of their own pinned revision. |

## Revision and mistakes

The revision view reads the existing versioned rules, which start with intervals of 1, 3, 7 and 14 days. Manual requests override adaptive dates for the same master. Dates use the student's configured timezone. Mastery follows the rule's consecutive verified-correct threshold. Reviewing a due question records activity separately from objective correctness.

Mistake Book distinguishes objective errors from descriptive answers the student rated partially correct or incorrect. It filters by subject, chapter, concept, scored difficulty, mistake frequency and status. Later reliable correct evidence can resolve a mistake for the same pinned revision while preserving its history. Migration 0121 retains the previous written error flag even when the student changes their self-rating. Legacy flags with unknown timestamps retain that uncertainty.

## Visual verification

Chromium rendered the actual production components with synthetic data at 1440 and 390 pixels, each in light and dark themes. The layouts use the supplied metric cards, stacked completion breakdown, revision plan, mistake cards and adaptive cycle. The accuracy chart uses bars with numeric denominators so weeks with sparse evidence remain readable.

- [Desktop revision](performance-evidence/desktop-light-revision.png) and [mobile revision](performance-evidence/mobile-dark-revision.png)
- [Desktop Mistake Book](performance-evidence/desktop-light-mistakes.png) and [mobile Mistake Book](performance-evidence/mobile-dark-mistakes.png)
- [Desktop performance](performance-evidence/desktop-light-performance.png) and [mobile performance](performance-evidence/mobile-dark-performance.png)

Signed-in staging verification remains open under REL-013.
