# Phase 3.04 - Examination player

The strict player displays one question at a time, preserves recorded numbering and marks, and keeps the authoritative countdown visible. The palette distinguishes visited, unanswered, answered and review-marked questions. Students can clear a response, navigate without a successful connection, save and advance after a server acknowledgement, and confirm final submission.

Each written answer opens in a collapsible panel beside the question. The writer reuses the Notes editor's Tiptap engine for plain text and line breaks, with native editing and undo. Historical rich responses use the compatible schema so saved headings, lists, tables and equations remain readable. The server validates the document, strips unsupported marks and attributes, and stores it with the attempt's response revision. The workspace does not load the personal Notes library. Prepared digital papers support single-part objective questions and structured written leaves. Objective scoring remains separate from written work awaiting review.

Handwritten submissions can be an answer book or pages attached to a question in the paper. The private file route provides preview and download. Page reordering and upload completion both check ownership and the database deadline. Failed transfers leave the selected file available for retry in the form. There is no post-deadline upload allowance. Paper-only self-assessment requires no upload and records separately labelled marks after submission.

Migration 0123 adds page ordering and question association to the existing private answer-sheet records. Older files remain available. This release does not publish source PDFs into the live player. The strict prompt and answer embargo continue to use the existing server boundaries.

## Verification

Focused tests cover response formatting, rejection of unsupported nodes, answer keys scoped to descriptive leaves, the Test Centre, strict expiry and paper selection. Chromium exercised the player with synthetic objective, written and handwritten fixtures in both themes at desktop and mobile widths.


Automated choice enforcement for digital original papers, published section-specific navigation restrictions, and signed-in cross-device uploads and preview checks remain open under REL-018. Review marks are local to the current player session.

## Upload-only answers

New Test Centre attempts accept answer-sheet uploads only. A manual submission requires an accepted file. Server deadlines still close attempts and retain accepted files. Existing attempts retain their original response mode. Practice offers Upload and Mark Done, and its question viewer still shows MCQ options and available solutions.
