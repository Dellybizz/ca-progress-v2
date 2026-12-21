# Phase 4.01 — Simple Academic Resource Library

The Resources entry is a read-only academic catalogue. It uses published registered documents and the existing published curated archive, preferring an explicitly reconciled repository record over a matching legacy record. Papers and answer files appear together only when the repository declares a matching relationship or the curated record already has a separate answer file. An unmatched published answer remains available in Suggested Answers. Missing files display as unavailable.

The catalogue uses the existing global navigation and palette. Desktop shows categories and filters on the left. Mobile keeps the same controls and compact rows in one column. Course, group, subject, source, attempt, MTP series, chapter and topic filters use recorded metadata. Chapter and topic filters are shown where metadata exists. Search uses public catalogue metadata. Date sorting uses registered attempt month or publication month and resolves ties by title and ID.

The existing reader now opens approved repository PDFs as well as curated PDFs. Downloads use the same release and access checks. Link-only records go to the registered source. Unpublished records, revision previews and strict-exam embargoes retain their existing access boundaries. Resource browsing no longer renders the personal workspace or creates an offline Resource snapshot. Notes, private file routes, existing offline Notes, storage, question extraction, Practice and Tests retain their own infrastructure.

Chapter & Topic Weightage aggregates recorded PYQ occurrence marks and verified primary topics. Chapters without a primary topic are shown explicitly. For subjects without repository evidence, the view uses the existing linked PYQ archive calculation at chapter level. Percentages describe the tagged evidence available for that subject. The catalogue does not fill gaps with inferred exams, answers or weightage.

No database migration. No new data capture or PDF generation. Existing uploads and publication workflows continue to register manually prepared files.

## Verification

The focused catalogue, publication, storage, Chapter Hub and existing interface regressions passed. Local PDF-route tests exercise an approved file, attachment disposition, original links, unpublished records and the active-exam answer gate. A read-only check against production metadata confirmed 12 published legacy 2025–2026 PYQs in Advanced Accounting and Corporate and Other Laws, with no separately registered answer PDFs for those papers. The existing September 2026 Advanced Accounting PDF returned HTTP 206 and the PDF file signature. No new-repository documents were published in the sampled production state.

Desktop and mobile screenshots rendered the implemented catalogue with registered published metadata. Compared with the supplied reference, the subject tab order follows the Intermediate curriculum, and filters with no metadata are omitted to keep mobile listings compact. Production checks of this candidate are pending under REL-023.

## Phase 4.02 — Manual registration

[Authorised upload procedure](MANUAL-MATERIAL-REGISTRATION.md). Published official, CA Progress, and partial answer PDFs now attach to the matching published paper via the validated document family. Extraction, academic review, structured answer resolution, and frozen Test pins continue through the existing services. No database migration.

Phase 4.02 local verification passed 29 focused checks, including an authorised HTTP route fixture, real synthetic PDF ingestion and the Cloudflare-compatible database fixture. TypeScript and changed-file lint passed. The broader local suite expects imported workflow and generated native files supplied by the release workflow. Hosted staff upload and public pairing verification remain pending under REL-024.

## My Study Files restoration

The original personal and shared file workspace is available at `/my-study-files`, alongside the published academic catalogue at `/resources`. The workspace uses the existing Notes, folders, uploads, sharing, Trash and offline snapshot records. Legacy file-workspace query links redirect to the renamed route with their state preserved. The academic catalogue and existing document viewer URLs retain their own routes. No migration is required.
## Phase 4.03 — Chapter and topic weightage

The [calculation contract](ACADEMIC-WEIGHTAGE.md) documents historical scope, denominators, mark integrity, and remaining evidence gaps. The Resources weightage page adds coverage, drill-down, an attempt matrix, a trend, and pinned source references. No database migration.

Phase 4.02 deployed in [production run 47127463522](https://github.com/Dellybizz/ca-progress-v2/actions/runs/47127463522). CI recorded 1,583 passes, one skip and zero failures. Hosted staff submission with a permitted paper remains tracked under REL-024.

Phase 4.03 verification passed 22 focused tests including a cross-check against a native-text synthetic PDF and its verified original occurrence. TypeScript and targeted lint passed. Production source reconciliation remains tracked under REL-025.

## Phase 4.04 - Integration, visual polish and verification

See [the candidate report and browser evidence](INTEGRATION-VERIFICATION.md). Hosted verification and clean exact-commit CI remain open under REL-026.

## Phase 4.05 · Implementation in progress

Manifest-backed academic publication, the durable processing queue, native
question indexing, delayed answers and a staff status panel are implemented
in the development branch. The full completion gate and production
reconciliation remain open. See [the audit and evidence](PUBLICATION-AUDIT-4.05.md).


GitHub Actions run 89 deployed the initial publishing flow and migration
0126. Run 91 deployed the externally supplied structure and intelligence
contract. The live build reported `fbb931b4cfa51129b1189b3f7bf3669736566210`,
served the exact repository submission schema, and returned HTTP 401 to
an anonymous staff taxonomy request.

The acceptance fixture covers verified shared scenarios, question
structure, internal choices for Practice, supplied difficulty and
relationships, answer linking and syllabus decisions. A complete original
paper with verified structure and verified applicable answers freezes
through the existing exam tables. Answerless timed mode, graphical assets,
full offered-mark coverage for optional charts, refresh of stored derived
priority after unrelated publications, and legacy reconciliation remain
open. See [staff interface evidence](evidence-4-05/README.md).

The [scope-correction follow-up](FINAL-SCOPE-4.05.md) records legacy
structured content preparation as a Phase 4.06 task and tracks the
remaining Phase 4.05 infrastructure and production acceptance gates.

The local follow-up adds top-level choose-N marks reconciliation and
verifies priority coverage refresh after publication, correction and
withdrawal. The owner deferred the new production academic submission.
REL-028 remains pending on the remaining infrastructure and release gates.

## Universal video viewer

One Video.js 10 player replaces native video controls in web previews. The existing verified MP4/WebM format boundary, protected byte-range stream and ownership decisions remain unchanged. No schema changes. Production playback and device acceptance are tracked by REL-VIDEO-001.

## Video player interface refinement

The universal Video.js skin now has a full-width timeline, elapsed/total time and separate control groups. Real local Chromium picture-in-picture entry and hidden-tab playback passed. Changing routes or closing the source still follows normal disposal rules. Live acceptance is tracked under REL-VIDEO-002.

The primary PiP action now opens the student workspace mini-player rather than a browser floating window. Local Chromium route fixture validates the same media element across minimize, navigation, restore and close. Native browser PiP remains separate in the context menu. REL-VIDEO-003 tracks live acceptance.

Startup shows a centered, accessible loading indicator and stable dark stage with reserved toolbar geometry before the player engine mounts; native buffering uses the same ring, preserves the existing video frame and keeps actual controls visible. The versioned public player asset is cp4. REL-VIDEO-004 tracks release acceptance.

Two video presentations now share the same engine: student file preview and explicitly published learning videos. The separate Resources → Videos catalogue and Resources Manager publishing control use a revision-pinned publication registry (migration 0138); original personal/shared files remain file previews. Study actions are device-local. Focused tests, SQLite access filtering, desktop/mobile Chromium fixtures passed; production verification tracked by REL-VIDEO-005.

## Media repository review 01 — MediaCMS

Independent D1 catalogue discovery adds bounded multiword search, stable count-free pagination and permission-filtered related lessons ranked by chapter/subject. Publication revalidates eligibility and exact inspected revision in the conditional write. Five local SQLite regression tests passed. No migrations, dependencies or existing media modifications. See [adaptation inventory](MEDIA-REPOSITORY-REVIEW-01.md). Full release and authenticated UI acceptance tracked by REL-VIDEO-006.

## Media repository reviews 02 and 03 — Vidya and Marsha

Independent adaptation: unique played coverage, private account/revision-scoped resume snapshots, Continue watching, bounded optimistic merge, export and deletion handling. Additive migration 0139; no changes to existing media or academic progress. Manual completion/timestamps stay device-local. Five focused tests passed. [Vidya](MEDIA-REPOSITORY-REVIEW-02.md) and [Marsha](MEDIA-REPOSITORY-REVIEW-03.md) inventory; hosted acceptance tracked under REL-VIDEO-007.

## MediaCMS and Marsha learning metadata

Additive migration 0140 supports staff-authored chapters, multilingual caption tracks, searchable transcript and explicit ordering within the assigned chapter. All reads and writes are current-publication/revision scoped; no private video changes. Five local focused tests passed, production and authenticated acceptance tracked by REL-VIDEO-008. [Implementation notes](MEDIA-LEARNING-IMPLEMENTATION.md).
