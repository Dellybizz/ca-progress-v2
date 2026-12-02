# Prepared answer workflow

Use the same staff endpoint and credentials as [prepared PDF ingestion](PREPARED-PDF-INGESTION.md). Answers can be registered, uploaded and extracted before any paper exists. Use the approved family and a named answer origin. Partial files may start at a nested label such as Answer 2(a). Extraction uses the confirmed academic ranges. Original pages and attachments are excluded under the same R2 rules.

## Staff operations

| Request at the academic pipeline endpoint | Purpose |
|---|---|
| GET `?answer-queue` | List current published question revisions requiring attention. Filter by `subject`, `chapter` (node ID), `topic` (node ID), source `attempt` (ID), `source`, `number`, `priority` or `status`. Use `offset` for pages of 100. |
| GET `?question-review=<questionId>&revision=<revision>` | Retrieve structured question content and source occurrence information with the existing edit capability. |
| GET `?answer-matches=<approvedAnswerJobId>` | Recompute candidates against the current bank. The same job can be checked again after a paper appears. |
| POST `answer-from-pdf` | Register a draft from confirmed matches with pinned file, page, occurrence, question version, coverage, provenance and reviewed answer blocks. |
| POST `publish-answer` | Existing authorized academic verification and publication action for a draft. AI drafts remain ineligible. |
| POST `answer-task` | Set priority and open, generation-pending or correction-required work state for a question revision. |
| GET `?answer-coverage&group=attempt` | Count eligible published and verified occurrence IDs and distinct master IDs by status. Group by `subject`, `chapter` or source `attempt`, and apply the queue filters. |

```json
{
  "action": "answer-from-pdf",
  "input": {
    "jobId": "<approved-answer-extraction-job>",
    "occurrenceId": "<verified-occurrence>",
    "labels": ["2(a)"],
    "coverage": "partial",
    "blocks": [{"type": "explanation", "text": "<reviewed answer text>"}],
    "keys": [],
    "rubric": []
  }
}
```

Use the exact official suggested-answer source record where it exists, retaining its ICAI attribution and source rights. Otherwise prepare independently authored content under CA Progress provenance. Do not generate content just to fill an empty task. The existing bank's typed blocks handle final answers, working notes, statutory provisions and alternatives, with separate objective keys and marking rubrics. An authorized reviewer compares structured content against the pinned PDF before publication. Repeating the registration for the same file and occurrence returns the existing draft or published answer ID. Register a corrected PDF edition for changed source bytes and review its new answer revision independently.

The matcher uses the canonical family and verified scheme, paper, attempt and MTP series metadata. It then checks the original question label, parent/child label relationship, current published master revision, section and reviewed question extraction. Missing questions, competing occurrences, absent or incompatible numbering, and scenario/choice-dependent matches remain unresolved. For a needs-review result with candidate IDs, a publisher can provide matchEvidence in the registration request after reviewing original source evidence. Other unresolved cases require correction or the existing academic review flow. Automatic candidate selection is scoped to prepared paper families with a verified occurrence. Legacy files retain the established manual linkage workflow.

Migration 0117 adds a deduplicated task per structured published question version and immutable answer artifact pins. Complete verified coverage removes the occurrence from the default unresolved queue. A partial or draft remains visible. Amendment and correction flags remain separate from provenance and qualify the reported state. Coverage counts one row per verified source occurrence, rather than counting extracted labels or child parts. A master question may appear in several source attempts and status buckets. Distinct counts are per bucket and should not be summed across buckets to estimate unique master totals. Unanchored published questions appear in the queue but are excluded from occurrence denominators. Current reporting uses published verified occurrence scope. Target-attempt eligibility still comes from the existing applicability service.

## References and assessment compatibility

The student question-bank endpoint provides a stable answer/document/version/page reference only after its existing practice-item or released-result access check. It opens the current rights-authorized repository publication only when the approved file equals the answer's pinned version. A previously issued PDF URL does not silently redirect to corrected bytes. Text for a released result continues to use its frozen answer ID. If the PDF pin is no longer the authorized publication, the result can retain its pinned structured content while its PDF reference is unavailable. Requests are private and recheck scope before streaming. Legacy curated resource PDFs continue to resolve through their existing resource identity, with the signed-in strict-test embargo applied to answer reads. Public ICAI sources can still be accessible independently of CA Progress.

New structured freezes require reviewed complete answers and the relevant keys or marking rubrics. Existing frozen tests, historical results and stored legacy resource paths are preserved. Practice can still reveal an unavailable-answer state through the existing HTTP 404 contract. No UI is required for this package.
