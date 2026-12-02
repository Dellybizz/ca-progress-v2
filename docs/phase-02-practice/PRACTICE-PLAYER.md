# Practice player

Open a saved Question Bank selection at `/practice/session/{id}?question=1`. Question and source occurrence revisions come from its pinned items. The player shows structured question content, ordered options, source metadata, applicable instructions, shared cases, nested parts, tables and formulas. The palette, arrows and resume link return to the owned session. An optional timer measures elapsed running time and pauses on request or at finish.

Select options before submitting an objective response. Submission and answer reveal have separate controls and records. Verified keys can score an entirely objective paper item when its published marks reconcile. Incomplete keys, written parts and unresolved choices leave the item unevaluated. The strict Test answer restriction applies to Practice reveal and answer resolution while an examination remains open.

Written work offers three independent paths.

- **Type in Notes** opens an owned question-linked note in the existing rich-text editor with its normal autosave and formatting. The question stays beside the editor on desktop, with an expanded view and contextual editing on mobile.
- **Write & Upload** supports private images and PDFs through existing file transfers, optional camera capture on supported devices, ordered previews, retry and removal. An in-flight transfer can be retried in the current tab. Removing an attachment detaches it from the question.
- **Mark as Done** records completion without a response or evaluation. Students can keep both Notes and attachments, including after marking done. Player progress includes submitted and self-reported completion. Objective accuracy counts only evaluated submissions.

The authenticated player endpoint accepts a session ID, item ordinal, action and request key. Same-origin writes require the player request header. Every command resolves the owned saved item before use. The endpoint only returns an answer for an explicit authorized reveal. The generic practice answer API recognizes the player’s reveal requirement. Migration 0119 adds owned player, item and attachment state alongside the existing Practice, Notes and upload data.

## Verification

Local SQL integration covers all eight supported formats, stored occurrence pins, cross-owner denial, strict Test embargo, selection versus submission, explicit reveal, submission replay, timer, skip, marks, private attachment linking, ordering, removal and foreign keys. The focused regression run includes the Question Bank, Practice overview, strict Test contracts, Test Centre and analytics. See phase status and REL-009 for the scope of staged browser verification.
