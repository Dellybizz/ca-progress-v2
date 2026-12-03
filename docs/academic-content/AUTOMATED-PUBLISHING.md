# Academic publishing manifest v1

Authorised sessions can retrieve the current sidecar schema with
`GET /api/admin/academic/pipeline?submission-spec` using an authenticated staff session.
The repository has [the schema](spec/submission-v1.json) and
[examples](spec/submission-v1.examples.json). The existing PDF naming, taxonomy
and [upload rules](UPLOAD-CONTRACT.md) also apply.

## Prepare and publish

In the staff Resource Library, use **Publish academic material** to upload
the PDF and a JSON submission. The equivalent authenticated POST uses
`multipart/form-data` with file fields `pdf` and `submission` and the
`x-ca-academic-editor: 1` header. The JSON has three properties.

| Property | Contents |
| --- | --- |
| `document` | Repository discovery metadata for a prepared document, including taxonomy revision and official source reference. The PDF file supplies the filename. |
| `manifest` | Submission schema v1, including the PDF checksum and academic review evidence. |
| `rightsEvidence` | Staff-reviewed publication evidence for the exact uploaded PDF. For an existing source, it must match the repository rights decision. |

A successful request returns the academic document ID, file ID and job
status. The source appears in Resources through its repository record.
The same PDF and submission may be retried after a transient error.

### Individual API operations

1. Prepare the PDF externally with selectable text. Confirm the approved
   reproduction permission and original source URL before submitting historical
   material. Review the exact output against the source and record that evidence.
2. Send `prepared-discover` to `POST /api/admin/academic/pipeline` with the
   existing structured metadata, canonical filename, source and taxonomy
   identifiers. Use the returned document ID. All POSTs require the
   `x-ca-academic-editor: 1` header, matching origin and the applicable staff
   capability. JSON commands use `{action,id,input}`.
3. Set repository rights with the existing `rights` command if approval has
   been granted. Upload the exact PDF bytes to
   `POST /api/admin/academic/pipeline?document=<documentId>` with
   `Content-Type: application/pdf` and `x-ca-filename`. The repository records
   the actual SHA-256 and PDF page count. Check them using
   `GET /api/admin/academic/pipeline?document=<documentId>`.
4. An academic publisher sends `publish-academic` with `id` set to the document
   ID and `input: {fileId,manifest}`. The manifest covers the exact saved bytes
   and is immutable for that file ID. Every PDF page must be covered exactly
   once by a range. Review evidence must describe what was verified, including
   matching question or answer content and classifications for the exact file.
5. Fetch status with `GET /api/admin/academic/pipeline?document=<documentId>&publication`.
   Jobs progress through the scheduled worker. Question exceptions include the
   page and printed label where known. Upload a separate answer with the same
   family and approved answer suffix. An answer may wait for its question paper.
   Its review evidence must cover the correct option or descriptive rubric
   wherever those are supplied.

## Reusable preparation prompt

> Retrieve the current CA Progress submission specification and naming rules.
> Use the approved academic taxonomy and exact source identity. Prepare a
> selectable-text academic PDF externally and return the PDF and a matching
> JSON sidecar. Record each printed label in order, its page, exact marks in
> half-mark units, parent and child references, taxonomy IDs, MCQ option order
> and structured academic blocks. Preserve instructions, choices, scenario
> text, figures and table cells. Classify each page as cover, instructions,
> questions, answers or original reference. Prepare answers as independent
> versioned PDFs. Record the exact byte SHA-256 and note unresolved fidelity,
> permissions, classifications, options, rubrics or references for staff review.
> Only staff evidence from the authorised review may attest correctness or
> publication permission. Mark independently written material as independent
> and preserve the distinction from genuine historical examination occurrences.

The production worker uses the existing native-text extractor and central
question, answer and coverage services. This revision supports replacements whose verified printed question labels
still map to the preceding paper. It holds advanced extraction cases and
structurally ambiguous replacements for review. Answers from an earlier
question revision remain available through their historical pins. A corrected
question starts without a verified answer until a corresponding answer
version is reviewed and uploaded. Include the corrected question PDF checksum
in `questionSha256` in each answer item.

For objective answers, put `Correct option: <original label>` in the
selectable text for the relevant answer subpart. The supplied option key
must resolve to that original printed label on the pinned question.

## External academic interpretation

The preparer supplies the academic content, structure, taxonomy and
verified assessments. The service checks supplied blocks, scenario
headings, section positions and question order against the selectable PDF
and reuses existing repository validators. For formulas, put the literal
PDF text in `sourceText` and the reviewed display expression in `latex`.
For shared case questions, supply `scenarios` with page and heading, then
refer to the corresponding `scenarioKey` on each question part.

Use `?submission-taxonomy=<published-revision-id>` to obtain taxonomy
identifiers. Use `?submission-questions=<chapter-node-id>` and its returned
`after` cursor to discover stable published question and revision IDs.
Use the existing question review route with the returned pins to retrieve
question structure. These requests require the existing academic read
permission. The versioned schema and synthetic field examples are linked
at the top of this document.

Submit reviewed classification factors under `assessment` and stable
question references under `relationships`. The supplied assessment and its
evidence remain pinned in the manifest. Difficulty must reconcile with
the approved rule revision. Dataset-dependent priority uses repository
coverage and applicability. An exact repeat must match the existing
content fingerprint. Other relationships require a cited academic rationale
and a compatible verified question revision.

The contract accepts equal-mark internal choices when the selected PDF
contains a verifiable printed OR between the declared alternatives.
Practice can use the verified multipart structure. A complete original
paper without choices can freeze after its printed duration, marks and
order are verified and the original attempt has applicable complete
answers. The normal exam freeze still checks keys and rubrics.
Choice-bearing papers can qualify for historical weightage when each
printed part and the complete paper structure reconcile. For a
`choiceGroup`, select one same-mark sibling alternative. Nested
groups apply the same rule. The offered total includes all alternatives,
the attemptable total includes one from each eligible group, and the
compulsory total includes only mandatory branches. Missing allocations
remain visible as unallocated. Answerless timed papers, wider selection
rules and unverified graphical assets still require further support.

For target-examination applicability, use an existing verified syllabus
pin and provide its generation, status, HTTPS evidence and review notes.
Include an `applicable` decision in the complete answer submission and
pin the exact question PDF checksum. The repository still requires a
verified answer and checks current statutory and syllabus restrictions
before accepting the decision.
