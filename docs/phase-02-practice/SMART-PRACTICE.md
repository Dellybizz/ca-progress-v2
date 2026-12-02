# Phase 2.05 — Smart Practice and Question Insights

## Changelog

- Added thirteen live-query categories at `/practice/smart`. Each opens the Question Bank with the category and target attempt preserved. Search and advanced filters intersect the category. The existing, owner-authenticated Practice session endpoint uses the same rules for selection.
- Added `/practice/insights/[id]` from Question Bank results and the Practice player. It shows verified, pinned question data, score rule versions and approved factor contributions, source dates and series, applicability, and separately grouped exact repeats, reworded questions, numerical variants, structural variants and related concepts.
- Used existing academic and student records. No database migration or duplicated category collections.

## Category decisions

| Category | Evidence |
| --- | --- |
| Most Repeated | At least two verified, rights-authorized PYQ occurrences of the question or a reviewed exact repeat. Ordered by actual exam appearances. RTP and MTP do not contribute to that ordering. |
| Hot Questions | Approved hot or very-high priority score and verified target applicability. |
| Easy, Medium, Hard | Existing approved difficulty classification for the selected target. |
| Latest PYQs | Verified PYQ occurrences with the newest source attempts first by default. Additional source and academic filters can narrow matches. |
| High Marks | Published questions worth at least eight marks. This is an explicit filter and has no effect on the scoring rules. |
| Important Topics | Reviewed topic link and an important, hot or very-high target priority score. Tiles count matching questions. |
| Amendments | Approved amendment linked by an affected or cleared reviewed candidate or a reviewed replacement for the target attempt. Outdated entries may be explored. The existing eligibility gate applies on session start. |
| Weak Topics | At least two distinct questions with eligible verified evaluations in a linked topic, using the latest correct or incorrect outcome for each question, with more incorrect than correct. Assisted and provisional attempts are excluded. |
| Unattempted | Owner has neither submitted nor self-reported completion for that question. |
| Previously Incorrect | Owner has a verified, unassisted incorrect evaluation. |
| Due for Revision | Owner's current revision schedule or an outstanding due request. |

The category counts measure matching question records. Question Bank shows how many of those can start a session in its current target and filters. The session service continues to deduplicate exact repeats. Independent practice uses no target-specific score. Question Insights projects only learner-safe metadata and numerical factor contributions, with no keys, workings, answer identifiers, staff evidence text, or private student data. Empty and insufficient states identify unavailable evidence. Hot Questions are a preparation aid.

## Verification

The local focused suite passed 23 tests spanning Practice, question-bank selection, repetition, scoring, syllabus applicability, analytics, and strict Test restrictions. Bank fixtures covered separate PYQ/RTP counts, category filters, eligibility checks, exact-repeat deduplication, owner-scoped outcomes, score explanation redaction and unavailable ranking after an approved amendment. Type checking completed and Git's whitespace check passed.

Chromium verified the implemented components at 1440px and 390px in both themes, including no document overflow, category links, the appearances table, the related-question disclosure and the insufficient-data state. Captures use synthetic inputs. The visual review reduced competing accents, made disclosure controls explicit and used the reference's card, difficulty-row and source-table hierarchy.

- [Desktop Smart Practice](smart-evidence/desktop-light-smart.png)
- [Desktop Question Insights](smart-evidence/desktop-light-insights.png)
- [Mobile Smart Practice](smart-evidence/mobile-dark-smart.png)
- [Mobile Question Insights](smart-evidence/mobile-dark-insights.png)

Local functional and visual acceptance passed. Final lint status could not be confirmed after the execution reviewer blocked a command that triggered external Visual Studio telemetry. Signed-in staging checks and authorized deployment remain pending under [REL-011](../release/PRE-RELEASE-CHECKLIST.md).
