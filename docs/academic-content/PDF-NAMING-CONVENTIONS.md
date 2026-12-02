# Academic PDF filenames

Use uppercase ASCII tokens, hyphen separators and the lowercase extension `.pdf`.

`CP-{COURSE}-{SCHEME}-{PAPER}-{ATTEMPT}-{SOURCE}[-{SERIES}][-{QUALIFIERS}]-{DOCUMENT_TYPE}.pdf`

The stable family is the entire prefix through the source and its verified series. Resolve it to the explicit repository identifiers below. Never derive database identities, relationships or storage keys from a filename. A filename describes an artifact and may be corrected. Document IDs, file IDs, question IDs, question occurrences and content-addressed object keys have their own lifecycles.

| Token | Registry and rule |
|---|---|
| Course | `INT` maps to Intermediate. `FND` and `FIN` are reserved for Foundation and Final until their course/scheme/paper mappings are approved. |
| Scheme | `NS` maps to `intermediate.new-scheme` for INT. Historical or other scheme codes require a verified registry entry before use. |
| Paper | INT/NS accepts `P01-AA` Advanced Accounting, `P02-LAW` Corporate and Other Laws, `P03-TAX` Taxation, `P04-COST` Cost and Management Accounting, `P05-AUDIT` Auditing and Ethics, and `P06-FMSM` Financial Management and Strategic Management. Map explicitly to the stable paper nodes in the [taxonomy](../phase-01-backend/02-ACADEMIC-TAXONOMY.md). Record subdivisions independently. |
| Attempt | Use verified exam month `YYYY-MM` with a two-digit month, bound to the course and scheme. A date in a filename never supplies an eligibility decision, release date or statutory cutoff. Use `NA` only for genuinely non-attempt material where the source permits an absent attempt. Hold attempt-required files with unresolved dates. |
| Source | `PYQ` past exam, `RTP` revision test paper, `MTP` mock test paper, `SA` standalone official suggested answers, `SM` study material, `CSB` case scenario booklet, `SU` statutory update, `CPQ` CA Progress original questions. In a paired answer filename use the question family's source, even when the answer's repository source type is `SA`. |
| Series | Use `S01`, `S02`, etc. for verified MTP series, minimum two digits with no arbitrary maximum. Inherit a verified series for its answer/reference. Omit only when inapplicable or verified unnumbered. Hold unresolved series for review and retain the literal printed designation. |
| Document type | `QP` prepared questions, `ANS` answers, `ORIGINAL` original-source reference PDF, `REF` other reference material, `MAT` prepared non-question study material. These labels do not grant access or determine repository file roles. |

Qualifiers, when needed, appear in this order: `OFFICIAL`, `CP` or `AI-DRAFT` for answer origin, then `PARTnn` for a partial deliverable, then `Vnn` for the artifact edition. Number partials within their answer stream and record actual question/part coverage separately. Use `V02` onward for corrected editions, never rename or overwrite prior stored artifacts. The bare `ANS` form is allowed for the single complete first-edition file in examples or legacy intake with explicit provenance. For new answer uploads use an origin qualifier, including when only one answer stream currently exists. If distinct deliverables would still collide, resolve their metadata and allocate a separate documented part or edition slot before uploading. Draft AI files stay private.

- `CP-INT-NS-P02-LAW-2025-01-PYQ-QP.pdf`
- `CP-INT-NS-P02-LAW-2025-01-PYQ-ANS.pdf`
- `CP-INT-NS-P02-LAW-2025-01-PYQ-ORIGINAL.pdf`
- `CP-INT-NS-P02-LAW-2026-09-MTP-S01-QP.pdf`
- `CP-INT-NS-P02-LAW-2026-09-MTP-S01-OFFICIAL-V02-ANS.pdf`
- `CP-INT-NS-P02-LAW-2026-09-MTP-S01-CP-PART01-V02-ANS.pdf`

Preserve actual source type, scheme, attempt, series, original designation and occurrence metadata in the repository. See [internal naming](../phase-01-backend/NAMING-CONVENTIONS.md) and the [answer contract](ANSWER-MANAGEMENT-RULES.md).
