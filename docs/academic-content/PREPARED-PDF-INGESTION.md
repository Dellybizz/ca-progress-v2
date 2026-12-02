# R2 prepared academic PDF ingestion

The primary input is a selectable-text CA Progress PDF. Each prepared question paper and each answer stream or partial has its own document ID. The same logical document ID survives a corrected PDF upload. An original ICAI PDF is a reference, never an input to the prepared job. The existing legacy extraction and OCR users retain their established paths.

## Staff requests

Send the examples below to `/api/admin/academic/pipeline` using an authorized staff session. Use the editor header `x-ca-academic-editor: 1` on same-origin POST requests. JSON requests use `Content-Type: application/json`. Rights, review and publication require the existing corresponding capabilities. Use the deployed site only after R2 has been released with owner approval.

1. **Register or look up the prepared document.** Repeat the same discovery request to recover its ID. A matching identity with different canonical metadata is rejected.

```json
{
  "action": "prepared-discover",
  "input": {
    "filename": "CP-INT-NS-P02-LAW-2026-05-PYQ-QP.pdf",
    "kind": "question-paper",
    "schemeId": "intermediate.new-scheme",
    "taxonomyRevisionId": "intermediate.new-scheme.bos-2026-05.r1",
    "paperId": "intermediate.new-scheme.p2",
    "attemptId": "intermediate.new-scheme:2026-05",
    "sourceType": "PYQ",
    "seriesStatus": "not-stated",
    "originalDesignation": "Verified printed designation",
    "paperLabel": "Verified printed paper label",
    "officialUrl": "https://www.icai.org/path-to-the-verified-source"
  }
}
```

The example URL and printed labels are placeholders. Use `kind: "answer"` and an `-OFFICIAL-ANS.pdf`, `-CP-ANS.pdf` or `-AI-DRAFT-ANS.pdf` suffix for an independent answer. An official suggested answer retains source type `SA`; the filename retains the source of its question family. A partial can carry `PART01`. Prepared question records extract without a linked answer. Use the existing answer review workflow to track uncovered or missing answers.

2. **Record rights and reference material.** Use the repository `rights` action with the current document generation and approved evidence for the prepared file. The prepared PDF is the repository source-of-record file for its own document ID, and uses the repository's existing `original` file role. A separately stored ICAI PDF uses a different document with `kind: "reference"`, its own rights evidence, and a staff-recorded `supplements` relation. External sources can be cited by official URL. Appended references use the `original` range role. Embedded PDF attachments remain opaque references and are never traversed by extraction. Originals, appendices, links and attachments remain subject to rights and answer-access review.
3. **Upload bytes.** POST the PDF body to `?document=<documentId>` with `Content-Type: application/pdf` and `x-ca-filename: <approved-filename>`. The limit is 12 MiB and 300 pages. The response returns `fileId` and inspected `pageCount`. `GET ?document=<id>` shows existing versions and relationships. Exact retries return the original file ID. Different bytes require a new filename edition such as `-V02-QP.pdf`; historic versions remain stored.
4. **Confirm page ranges.** If available, `GET ?document=<id>&file=<fileId>&boundaries` proposes ranges from recognized top-level PDF bookmarks: Cover, Examination instructions, Rewritten questions, Rewritten answers and Original ICAI reference. Proposals are unconfirmed. A missing or unreliable outline requires manual ranges. Ranges are inclusive physical PDF page numbers. Cover every page once, including excluded reference pages. Compare against the rendered document before confirming. Send the existing `enqueue` action with the file ID, not its document ID.

```json
{
  "action": "enqueue",
  "id": "<fileId>",
  "input": {
    "boundaries": {
      "confirmed": true,
      "pageCount": 20,
      "ranges": [
        {"from": 1, "to": 1, "role": "cover"},
        {"from": 2, "to": 2, "role": "instructions"},
        {"from": 3, "to": 12, "role": "questions"},
        {"from": 13, "to": 20, "role": "original"}
      ]
    },
    "expectedQuestionLabels": ["1", "1(a)", "1(b)"]
  }
}
```

Supply the full expected label list where known. An answer job uses `answers` instead of `questions`. Cover and original pages are excluded. The existing job key pins the file and settings; an exact retry is idempotent, while a changed manifest for an already queued file requires operator review before resubmission. The worker rechecks the actual PDF page count before extraction. A prepared question job does not attach answer files for extraction; register a separate answer job instead.
5. **Check and review.** `GET ?job=<id>&status` returns progress, retries, failure checkpoints and current review state. `GET ?job=<id>` returns the staff review when ready. Transient failures retry through the existing bounded retry worker. For missing text or a failed PDF, correct the artifact and register the corrected edition. A designated page without usable text blocks approval. The review payload keeps physical/printed page locators and the pinned source metadata. Use review corrections for uncertainty in numbering, options, choices, tables, formulas, figures, dates and marks. Native text extraction preserves text and spatial gaps, but complex table structure, diagrams and academic completeness require manual comparison and correction. Keep missing parts visible in review.
6. **Handoff to the existing bank.** Approve the extraction only after all issues are resolved. `GET ?job=<id>&handoff` returns approved structured extraction for the current file. Use the existing question, scenario, classification review, occurrence and applicability actions for human-reviewed mapping. Reuse the existing master ID for corrected versions, and keep the earlier verified occurrence as the historical pin. Prepared occurrence insertion requires an approved handoff whose label and page match; it rejects a second verified appearance of the same paper, attempt, source and series with the same normalized printed question number. No automatic taxonomy decision, candidate promotion or answer publication occurs. Answers remain subject to their own access and approval rules.

The R2 implementation uses the existing storage and database schema. Content upload and publication still require staff authorization.
