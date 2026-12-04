# Direct question submission v1

Send JSON to the existing staff academic pipeline as action `direct-question-upload`. Use the existing same-origin editor request header and `academic.edit` permission.

The action's `input` contains `schemaVersion: 1` and a `questions` array with one to twenty existing Question Bank draft payloads. Each entry requires a stable `id`, `expectedRevision` (zero for new entries), `title`, a published `taxonomyRevisionId`, `chapterId`, `format` and ordered `parts`. Optional `marksHalf` stores integer half-marks. Optional `academicLinks` points to topic and concept nodes that belong to the selected chapter. Parts use the existing bank content contract, including existing shared scenario revision pins and ordered MCQ options.

The entire batch is prepared before one database batch writes the drafts and per-revision audit rows. An identical replay returns the original revision pin. A changed payload targeting an existing revision fails. The endpoint returns pins for created revisions. Review, publication and separate answer attachment use existing editor actions.

Input errors return HTTP 422 with an `issues` array containing a machine-readable `code` and JSON Pointer `path`. Version 1 is independent of the PDF publication sidecar and rejects unsupported versions. Upload creates question drafts. Staff can verify a submitted source reference independently of any PDF upload.

Optional source metadata records the claimed original number, source type, attempt, series, page and original reference. The backend checks supplied attempt and document IDs against the question taxonomy. It stores this information with the revision audit row as submitted provenance. Submitted references remain unverified until an authorised reviewer verifies them.

Use `historicalOccurrences` to submit up to 50 references per question revision. Each reference supports its own question label, original page or page range, half-marks and submitted evidence. Staff with academic publication permission can submit an atomic batch using `direct-occurrences-verify`. Each review identifies the question ID and revision, the zero-based `historyIndex` (omit for the primary reference), reviewer evidence and a publication-rights reference. The verified occurrence enters the intelligence queries only once the pinned question revision is published.
