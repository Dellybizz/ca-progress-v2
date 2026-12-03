# Phase 4.05 publication evidence

## Production read-only audit

The Phase 4.04 catalogue listed these papers. For every row, the published
paper checksum had zero exact matches in the academic document file
repository and the catalogue answer field was empty. The counters below
describe linkage to these exact PDFs, independent of any unrelated question
records for the same subjects or attempts.

Exact SHA-256 comparison identified unmodified workspace copies of all
12 production PDFs. Read-only inspection showed one cover per file and
a trailing run without selectable text. The existing native boundary
suggester returned no confirmed ranges for any of the 12.

| Attempt | Accounting catalogue ID prefix | Accounting pages / text run ends | Law catalogue ID prefix | Law pages / text run ends |
| --- | --- | ---: | --- | ---: |
| January 2025 | `fcbab537` | 48 / 20 | `47c21fb4` | 60 / 16 |
| May 2025 | `15ef9f03` | 52 / 21 | `ca1736d8` | 49 / 13 |
| September 2025 | `375a5738` | 46 / 18 | `0e7973fe` | 76 / 20 |
| January 2026 | `004bdd5b` | 48 / 20 | `94dacc3f` | 72 / 16 |
| May 2026 | `eed12dae` | 53 / 21 | `a4f0d384` | 41 / 17 |
| September 2026 | `51d2f1dd` | 53 / 21 | `33fb497b` | 44 / 17 |

The end pages above are observations from text extraction only. Use them
to locate the candidate boundary during review and record the page roles
only after comparing the exact PDF with its source.

Each row remains published in Resources and pending exact-file
reconciliation. Across these 12 files there are zero exact-file-linked
Practice questions, zero exact-file-linked frozen papers, zero papers with
verified weightage coverage for the published bytes, and zero catalogue
answer PDFs. The catalogue state and checksum audit provide no independent
evidence of permission, text boundaries or correspondence with the official
marking and question structure. Complete that review for each exact PDF
prior to processing it.

The separate PYQ labelled subject `b` is `07f9ce2c-fded-4502-a5c1-932c9baadb98`
with stored session `f`, year 2015 and a catalogue answer reference. Its
paper checksum has no exact repository match. Its academic identity
remains unresolved.

The January 2025 Advanced Accounting legacy OCR job
`icai-inter-2025-01-p1-ocr-review` is awaiting review. It has a blocking
`missing-questions` issue and review issues for OCR, figure placement
and a choice boundary. This belongs to a distinct repository PDF version.
All these production records were preserved.

## Read-only legacy extraction dry run

The native extractor ran against the exact files over the candidate text
ranges above. These are parser diagnostics. Some numbered instructions and
table rows resembled questions, so the detected rows are unsuitable for use
as official question counts, classifications or offered marks.

| Attempt | Accounting duplicate labels | Accounting rows missing marks | Law duplicate labels | Law rows missing marks |
| --- | ---: | ---: | ---: | ---: |
| January 2025 | 119 | 186 | 22 | 76 |
| May 2025 | 60 | 106 | 18 | 55 |
| September 2025 | 52 | 107 | 24 | 79 |
| January 2026 | 83 | 117 | 22 | 62 |
| May 2026 | 56 | 133 | 22 | 72 |
| September 2026 | 83 | 148 | 28 | 70 |

Every file also produced a choice-boundary issue. The existing files
need source-reviewed structured submissions that distinguish repeated
printed labels, preserve instructions and tables, and identify the
academic page boundaries. No dry-run rows were registered as questions.

## Local acceptance evidence

The new-document integration fixture uses original synthetic text. It
exercises API service authorization, exact SHA-256 validation, publication
queue creation, duplicate submission, concurrent claims, ingestion,
verified question registration, paper coverage, a missing answer and later
answer resolution. It also asserts that archiving the publication hides the
indexed Practice question while retaining its immutable record. This fixture
uses an isolated test repository. The test does not establish new production
availability or academic fidelity for existing historical papers.

## Completion gate

The staff Resource Library now offers a single academic upload and publish
action for prepared PDFs. The integration fixture also verifies a corrected
paper under the same stable question identity as a new immutable revision.

Open items include reconciling the 12 catalogue-only records, resolving
ambiguous corrections and diagrams, automatically refreshing stored
priority after related dataset changes, and handling offered-mark coverage
for optional questions. Complete answer-backed originals with verified
applicability now use the existing freeze path. An answerless freeze
requires an explicitly supported timed unevaluated mode.
[Staff screenshots](evidence-4-05/README.md) use the actual UI components
with synthetic states. Production has yet to process an authorised
new academic submission as acceptance evidence.
