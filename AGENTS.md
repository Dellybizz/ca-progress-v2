# CA Progress permanent development guidance

Work through four approved phases in order: backend architecture and system rules, interactive Practice, strict Tests, and the complete PDF Resource Library. Begin with the read-only audit. Read the approved project documentation before each package. Implement only the assigned package, report the result, correct outstanding problems, and wait for explicit approval before proceeding. The original Phase 1 packages are owner-approved and the backend is deployed. Continue at the assigned package boundary.

Preserve existing functionality and compatibility. Reuse the approved stack and avoid unnecessary dependencies. Keep secrets private. For in-scope CA Progress website work, use the established GitHub release branch and Cloudflare production workflow without requesting repeated approval. Diagnose and fix in-scope release failures, retry, and verify the live build before reporting success. Respect explicit hold instructions and required platform approvals. Do not run destructive database operations. Record architectural decisions, reasons and unresolved issues.

Use one central question repository. Preserve original documents, numbering, marks, numerical values, attempts and occurrences. Version changes and retain historical answers. Distinguish exact repeats from variants, and PYQ frequency from RTP and MTP. Check applicability for a specific exam attempt. Never fabricate academic information or publish unverified material. Record reproduction and adaptation permission.

Practice and Tests use the same academic repository. Practice may reveal answers and hints. Strict Tests withhold both and use server deadlines, frozen papers and locked submitted or expired responses. Keep student data private and deduplicate analytics.

Use the approved PDF cover, corner watermark and light background watermark. Preserve academic structure, spacing, margins and pagination, including full exam instructions. Avoid excessive blank space. Include a functional View Original PDF link and required attribution. Render and compare every page with the original before approval. Confirm publication rights.

Every package closes with completed work, changed files, database impact, actual test results, existing behaviour verified, independent decisions, blockers, remaining work and an explicit acceptance verdict. Update the decision log, changelog and phase status. Stop at the package boundary.

## Permanent content and release references

Read the [content creation rules](docs/academic-content/CONTENT-CREATION-RULES.md), [PDF names](docs/academic-content/PDF-NAMING-CONVENTIONS.md), [upload contract](docs/academic-content/UPLOAD-CONTRACT.md) and [answer management rules](docs/academic-content/ANSWER-MANAGEMENT-RULES.md) before preparing or uploading academic material. Preserve separate question and answer artifacts, verified source identity, rights and version history. Treat original ICAI PDFs as references for prepared academic content. Production OCR of originals is optional for this workflow. Preserve OCR used by other features.

Use the [website-wide pre-release checklist](docs/release/PRE-RELEASE-CHECKLIST.md). Append new outstanding requirements there with permanent IDs and record verification evidence without marking deferred checks as passed. Continue ordinary security regression testing and correct discovered vulnerabilities. Maintain the [academic decisions](docs/phase-01-backend/DECISION-LOG.md) and [phase status](docs/phase-01-backend/PHASE-STATUS.md).

Read the [permanent Phase 2 UI and development instructions](docs/phase-02-practice/PERMANENT-UI-INSTRUCTIONS.md) before each of the eight Practice packages.

## Permanent public asset system

Read [the asset system contract](docs/design/ASSET-SYSTEM.md) before adding or replacing logos, icons, fonts, illustrations, marketing artwork or other shared public visuals. Use semantic IDs in `config/assets/catalog.json` via `assetUrl` / `AssetImage`, approved placement policies via `BrandLogo`, and the canonical typed `Icon` component. Do not introduce duplicate logo paths, external asset hotlinks, or one-off icon libraries. Do not place any private files in public assets or cache them. Run `npm run assets:sync` for changed source files, commit the generated fingerprinted copies, and require `npm run assets:check` plus full CI. Existing academic PDFs and student file storage are not part of this catalogue.
