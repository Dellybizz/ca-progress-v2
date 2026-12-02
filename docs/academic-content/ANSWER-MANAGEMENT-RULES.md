# Answer management

Question and answer PDFs are separate artifacts. They may arrive in either order. Register an answer draft independently if its paper is unavailable and hold it from publication until a reviewer verifies the relationship. Link with explicit repository document IDs, using `suggested_answer_to` where semantically appropriate. Independently authored solutions keep CA Progress origin even when associated with an official paper. Verify matching scheme, paper/section, attempt, family source and series. The relation's existing paper/attempt check does not substitute for this full review. Where a correct relation cannot be expressed through an existing interface, hold publication until the mapping can be recorded.

| Origin | Rule |
|---|---|
| Official suggested answer | Label ICAI suggested answer. Keep its own official source identifier, source edition, attribution, printed numbering and rights evidence. Cite the actual official answer location. |
| Official reference | Use `official-reference` for reference evidence. Keep it distinct from a verified publishable official answer. Follow its rights and access scope. |
| CA Progress solution | Label independently authored CA Progress solution. Record authorship, method, assumptions, applicability and reviewer. Preserve it separately when an official answer exists. |
| AI draft | Record `ai-draft` and keep private. An independently verified revision can be submitted as recorded CA Progress-authored content only after appropriate academic and publication review. Never publish the AI draft or label it official. |

Pin question ID and revision, part keys and applicable occurrence IDs. Track covered parts, omissions, alternatives, marks and applicability. A partial answer remains partial even when the filename includes `ANS`. Keep question source type and original source/series metadata intact when linking the answer. Preserve historical answer versions, review evidence and prior assessment pins. Corrections use a new edition and repeat review. Do not overwrite official, independently authored or historical alternatives.

Release answers only through authorized practice or post-test access rules. Strict Tests must embargo answer bodies, hints, links, attachments and answer-bearing metadata until allowed by server state. PDF links, originals, corrections, previews, caches and alternate endpoints must respect the same boundaries.

See the [implemented prepared answer workflow](PREPARED-ANSWER-WORKFLOW.md) for queue retrieval, matching, verification and versioned references.
