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
