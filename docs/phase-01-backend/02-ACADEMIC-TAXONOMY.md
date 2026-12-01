# Phase 1.02 academic taxonomy

CA Intermediate under the New Scheme is the initial catalogue. The fixture represents the ICAI Board of Studies chapter indexes for the May 2026 study-material baseline. It contains six papers, six paper sections or parts, 16 modules, 94 chapters, 40 explicitly indexed units, and one sourced topic/concept example. Chapter and unit labels are transcribed from official index headings. The fixture contains no question or answer content.

| Group | Paper | Code | Paper subdivisions |
|---|---|---|---|
| I | 1 · Advanced Accounting | AA | Modules directly under the paper |
| I | 2 · Corporate and Other Laws | LAW | Part I · Company Law and Limited Liability Partnership Law; Part II · Other Laws |
| I | 3 · Taxation | TAX | A · Income-tax Law; B · Goods and Services Tax |
| II | 4 · Cost and Management Accounting | COST | Modules directly under the paper |
| II | 5 · Auditing and Ethics | AUDIT | Modules directly under the paper |
| II | 6 · Financial Management and Strategic Management | FMSM | A · Financial Management; B · Strategic Management |

```mermaid
flowchart TD
  C["Course and scheme"] --> G["Group and paper"]
  G --> S["Optional section and module"]
  S --> H["Chapter and optional unit"]
  H --> T["Topic and optional subtopic"]
  T --> P["Primary reporting topic"]
  T --> X["Concept associations"]
```

An ordered hierarchy allows optional levels. A direct parent must be earlier in the hierarchy, which also prevents cycles. For example, Law Part II has chapters without an intervening module. ICAI's Income-tax Law material also uses internal Section I–V labels within modules; the fixture records these labels as official subdivision metadata on chapters under the relevant module.

Use the concept illustration from the supplied visual as a reviewed example: Paper 3 → GST → Module 2 → Input Tax Credit → Blocked Credits → Section 17(5). A question may link multiple topics and concepts. Its primary topic is a member of its linked topic set and can be null while unclassified. A concept can be linked from multiple questions without duplicating its canonical identity.

## Integration contract

Map course, group, subject, attempt and syllabus version concepts to the existing D1 catalogue and academic context described in Phase 1.01. This package ships flat fixtures with parent IDs and provenance. The adapter must map IDs explicitly and preserve existing chapter references. Do not match ambiguous free-text labels automatically. Keep a revisioned node-to-version assignment and immutable original occurrence independently of renamed nodes or later statutory amendments.

The 12 already published Accounting and Law PYQs remain document records. They do not seed the question bank and this package does not import them.

## Verified coverage and gaps

- Eight past attempts are confirmed by the ICAI archive. January 2027 is a study-material reference only. The May 2026 baseline is applicable as study material for May and September 2026 and January 2027, with attempt-specific supplemental documents considered separately.
- Historical attempts through January 2026 have identifiers and intentionally unmapped syllabus versions. Later editions, including May 2027 material, have not been mapped here.
- ICAI paper indexes establish chapter order and specifically listed units. An exhaustive below-chapter topic or concept catalogue was not verified. Beyond the sourced GST example, missing levels remain unpopulated until there is chapter-level evidence and review.
- The fixture records no statutory outcome, document publication date, or MTP series roster without a specific supporting document. A named chapter is not proof that any individual question is applicable for an attempt.
- Foundation, Final, and other schemes can follow the same model when verified content is available.

Sources are attached to each chapter in [the configuration](taxonomy/academic-taxonomy.json). Start with the [ICAI Intermediate syllabus/material index](https://www.icai.org/post/19156), the [May 2026 BoS applicability circular](https://boslive.icai.org/assets/BOS_Study_Material_applicable_for_May_2026_Examination.pdf) and [the official paper archive](https://www.icai.org/post/question-papers-intermediate-course).
