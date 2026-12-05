# Question Viewer refinement

## Phase 1 decision and changelog

- QV-01: Use the position in the displayed Practice session for student-facing numbering. Keep the original question ordinal as the session navigation identifier.
- QV-02: Put the current question number and session length in the top-left header. Remove the question title and printed root label from the reading view. Keep subpart labels and marks.
- QV-03: Replace progress dots with a narrow, scrollable numbered rail, including active and completed states. Keep the current button visible without scrolling the question body.

No database or academic-content change.

## Phase 2 decision and changelog

- QV-04: Bound the reading pane between the fixed header and footer. The question rail retains its own navigation scroll.
- QV-05: Size the question card to its content, align subpart labels and marks, and leave clearance below the last line.
- QV-06: Pin explicit column headers within the current table while preserving horizontal scrolling on narrow screens. Existing unmarked rows retain their academic content and layout.

No database or academic-content change.

## Phase 3 decision and changelog

- QV-07: Open a separately scrollable Answer Viewer beside the question on desktop and as a full-width panel on mobile. Use the existing answer authorization and unavailable states.
- QV-08: Reveal the panel from the question viewer’s middle-right edge. Reverse the transition on close and honor reduced motion.
- QV-09: Retain the question reading position, scope keyboard focus to the visible mobile view, and let Escape close the answer first.

No database or academic-content change.

## Remaining phases
- Phase 4: Answer writing, submission and full regression checks.
