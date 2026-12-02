# Phase 2.06 — Personal Practice workspace

My Practice Notes groups owned typed work and question-linked private files. Search and filters cover subject, chapter, typed work, handwritten work and bookmarks. Editing opens the existing Notes editor, with its established autosave and synchronization. Opening the associated session preserves the question revision and gives access to the existing verified solution comparison. The main Notes entry links back to My Practice Notes.

Practice History shows active, paused and completed saved sessions. Pause preserves the position and stops the timer. Review keeps the original item order and shows submitted responses, completion and prior reveal status. Opening a solution again rechecks access. Bookmarked-question practice uses the existing owned Question Bank filter.

The player displays current saved records separately for viewing, drafting, submission, handwritten work, completion, reveal, assessment, evaluation and revision. This display summarizes saved state, so its list order does not assert event chronology. Reopening the same item does not generate another view. Mark as Done remains independent of typed and handwritten work.

Practice attachments continue to use the private Resource transfer and preview routes. The device keeps unfinished transfers in the existing owner-scoped IndexedDB store under a question-specific scope. Retry can pick up stored bytes or a received upload ID after reload. Ordering detects conflicting changes and retries do not duplicate attachments. An image occupies one thumbnail and a PDF occupies one file card, with its own page navigation in the existing viewer.

Practice session actions require connectivity. Notes keep their existing offline synchronization, and unfinished attachments can be retried from the device that holds their bytes. No new tables or migrations.

## Visual evidence

- [My Practice Notes](workspace-evidence/desktop-light-notes.png)
- [Practice History](workspace-evidence/mobile-dark-history.png)
- [Handwritten work](workspace-evidence/mobile-light-handwritten.png)
- [Question Activity](workspace-evidence/mobile-light-activity.png)

Captures use synthetic data. The layout follows the supplied card, thumbnail, progress-bar and activity references using existing light and dark theme tokens.
