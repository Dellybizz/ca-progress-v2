# Naming conventions

| Field | Convention | Example |
|---|---|---|
| Course / scheme | Lowercase immutable ID, label stored separately | `intermediate.new-scheme` |
| Academic node | Early namespace plus explicitly minted stable suffix | `intermediate.new-scheme.p3.b.c8` |
| Display | Official label and original local designation stored separately | `Input Tax Credit`, `Chapter 8` |
| Course-scoped attempt | `YYYY-MM`; scheme-qualified uniqueness for integration | `2026-05`, `intermediate.new-scheme:2026-05` |
| Syllabus snapshot | Separate revision key | `intermediate.new-scheme.bos-2026-05.r1` |
| Source type | Uppercase stable code | `PYQ`, `MTP`, `SA` |
| Original designation | Literal as printed, including section or series wording | `Series II` |
| MTP series | Positive integer when verified. Otherwise null with a status | `2`; `null` plus `pending` |

Minted suffixes may reflect the first verified fixture. Once assigned, they remain stable if an official chapter is renamed or moved. Change the label, ordering, and parent through versioned membership and keep previous labels as aliases. Mint a new ID for genuinely new material. Handle chapter splits or merges through reviewed lineage. Group, syllabus and paper context are separate fields; avoid decoding an ID to decide current routing. Foundation and Final will receive their own course/scheme scopes.

Source types are defined in [source-types.json](taxonomy/source-types.json). A suggested-answer document can link to its specific PYQ, RTP or MTP original through a document relation while retaining its own SA source type and official designation. A mock series is scoped to scheme, attempt and paper where applicable, with no predetermined count. Keep verified numbers distinct from source labels. Missing series is not Series I.

Store the original exam attempt, document publication date, syllabus version, and source-backed statutory applicability date separately. Publication and applicability dates use ISO calendar dates when explicitly known; unknown values are null. Do not derive any date by taking the first day of an attempt month. Version mappings describe which edition was used. Question eligibility requires its own review.

Search aliases point to canonical nodes under a scoped catalogue. Aliases aid lookup, never change the official label or auto-merge similarly named chapters across papers. Use the linked topic set and primary membership constraint for reporting. Shared concepts may be attached to multiple question versions.

For public artifact filenames and document families, see [PDF naming conventions](../academic-content/PDF-NAMING-CONVENTIONS.md).
