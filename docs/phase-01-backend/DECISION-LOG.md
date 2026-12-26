# Academic backend decision log

## R1 · Permanent content policy

- The owner confirmed all original Phase 1 packages are approved and the backend is deployed. R1 records operating rules as a follow-up and does not reopen Phase 1.
- Use separately assigned ChatGPT preparation tasks for branded selectable-text question and answer PDFs. Accept delayed answers. Use original ICAI material as reference subject to recorded rights. Production OCR of those originals is optional for this workflow. Preserve existing OCR capabilities.
- Use a shared filename family and explicit repository IDs, source relations, answer origin, coverage and version history. Hold ambiguous sources, labels and unsupported intake paths for review.
- The final authenticated security audit is deferred to final public release. Continue ordinary regression checks and fix actual vulnerabilities as discovered. Record requirements and evidence in the website-wide [release checklist](../release/PRE-RELEASE-CHECKLIST.md).

## R2 · Prepared PDF extraction

- Version the prepared document independently of its reference, pin an explicit page manifest to each job, and use native extraction for the prepared pages only.
- Keep extraction review and question publication independent. Reuse existing question bank, classification and applicability actions. Require approved page and label evidence for prepared occurrence registration and keep earlier verified occurrences when editions change.

## R3 · Prepared answer repository

Store immutable answer artifact pins beside the shared versioned answer repository. Infer safe candidate associations from verified prepared families and occurrence labels, keep uncertain cases for review, and derive coverage from verified published content. Leave frozen answer IDs intact and apply eligibility checks only to new freezes.

## R4: Integrated answer resolution and release evidence

Prefer a verified complete practice answer, require current backing-file rights for prepared answers, and match against the source edition tied to the occurrence. Apply eligibility changes to new freezes while retaining historical pins. The final signed-in audit stays deferred. Require a passing build and candidate verification before deployment or a Phase 2 readiness decision.

## Phase 2.03 Practice workspace

Store optional timers, current position and self-reported completion on existing owned Practice selections through additive player state. Reuse private Notes and resource records for written work. Keep objective submission, verified evaluation and explicit reveal separate so completion cannot inflate accuracy or bypass the existing strict Test embargo.

## Phase 2.05 Smart Practice

Use the central question selection query for Smart Practice category discovery and launch. Keep actual examination repeats distinct from supplementary papers. Restrict learner-facing insights to reviewed public question versions, applicability and approved score contributions. Derive personal signals from owned Practice activity and surface insufficient evidence.

## Phase 2.06 Personal Practice workspace

Reuse owned Practice item and session state, the Notes editor and the Resource transfer queue. Scope incomplete device uploads by owner and Practice item. Keep the activity summary tied to actual saved state and recheck answer access when reviewing historical sessions.

### Phase 2.07 Practice metrics

Use existing student activity and private Practice records as the source. Retain written mistake evidence on the existing assessment row and keep manual dates in the existing revision queue. See [metric definitions](../phase-02-practice/PRACTICE-PERFORMANCE.md).

### Phase 2.08 Practice integration

Keep written work on the existing Notes and private attachment paths. Use compact native disclosure navigation and stack the question workspace at smaller widths. See the [verification report](../phase-02-practice/PHASE-2-COMPLETION-REPORT.md).

### Phase 3.01 Test Centre entry

Keep Practice as the student entry point and retain the existing exam and archive routes. Personal score aggregates use only released timed objective marks and their pinned denominators. See [Phase 3.01](../phase-03-tests/PHASE-STATUS.md).

### Phase 3.02 examination snapshots

Use existing frozen paper triggers and exact half-mark selection. Require acknowledgement before the existing server clock starts. Keep self-assessed marks separate from both objective scores and rubric-based revision evidence. See [Phase 3.02](../phase-03-tests/TEST-BUILDER.md).

## Phases 3.05–3.06 — Examination evidence

Keep frozen exam, faculty and Practice evidence in their existing repositories. Append owned exam evaluation revisions keyed to pinned questions and answers, and derive analytics from the latest released revision per attempt. Reuse the revision queue for requested exam questions. Keep self-assessment outside independently evaluated totals.

## Phase 3.08 - Exam expiry and presentation

Use frozen paper item marks when finalising an expired attempt. Preserve legacy item scoring and previously persisted results. Keep the responsive question palette and answer workspace in the existing Test Centre player. For paper modes, present observable file and mode status. Treat the hosted student journey and exact release build as separate evidence gates under REL-022.

## Phase 4.01 — Academic material catalogue

Use published repository and curated records to serve the Resources catalogue. Pair explicit answer references, route documents through the existing viewer and access boundaries, and derive weightage from existing tagged evidence. Keep private uploads and Notes infrastructure separate from the Resources listing.

### Phase 4.05 prepared publication

- The authorised staff Resource Library submits the prepared PDF and reviewed
  sidecar in one action. Repository registration is idempotent, and the
  repository publication transition creates the durable queue entry.
- An exact-label correction creates immutable revisions under the existing
  question identities. Changes to printed labels require a reviewed mapping.
  A solution for a corrected paper must identify the exact question PDF by
  checksum. Earlier answer and occurrence versions remain pinned to their
  original records.

## Inline answer writer

Digital tests keep the existing response format and deadline checks. Practice answer drafts are scoped to the signed-in account and session question on the current device.

## Upload-only answers

New Test Centre attempts accept answer-sheet uploads only. A manual submission requires an accepted file. Server deadlines still close attempts and retain accepted files. Existing attempts retain their original response mode. Practice offers Upload and Mark Done, and its question viewer still shows MCQ options and available solutions.

## Shared structured academic rendering

Extend the existing block allowlist and stored JSON with typed rich runs, table cells, layout and standalone raster figures. Existing structured content keeps its current revision identity. Staff previews, Practice, Tests and solutions render the same block types. Repetition continues to derive searchable text from the stored blocks.

## Shared student navigation continuity (2026-12-20)

Remove route-dependent document zoom because Notes requires native canvas coordinates, and changing root zoom alters the shared header and responsive breakpoints. Use explicit responsive navigation dimensions with the existing app layout. Animate active selection and routed content only; delay the loading bar for quick navigations, preserve Next.js prefetch and avoid global caching of private or timed data. Explicit standalone/fullscreen actions remain opt-in. No data model, session authorization, or migration changes. Browser acceptance is tracked under REL-NAV-001.

## Single PDF viewer and live input geometry (2026-12-20)

Remove the legacy PDF.js Reader runtime fallback; inline, fullscreen and offline blobs route to EmbedPDF only. Retry the same viewer on startup failure. Preserve protected resource authorization and non-viewer PDF processing. Patch the verified upstream stage narrowly to refresh its viewport before hit testing, normalize live client bounds without applying DPR twice, and version the patched public assets separately. Only public viewer code is eligible for service-worker caching, never private document bytes.

## Universal page switching (2026-12-20)

Replace the student-specific content fade and click-timed infinite progress bar with one root route-commit transition. Animate a short-lived non-interactive overlay clipped to the routed content; never alter the persistent header, scroll container, Notes canvas or PDF pointer geometry. Recognize URL-backed page tabs separately from ordinary search/filter changes, honor reduced motion, clean up on interruption and use a bounded timeout independent of network loads. Existing loading boundaries provide real loading feedback. No data, authentication or migration changes.

## Responsive dock motion under heavy route loading (2026-12-20)

The live Notes route hid the primary indicator and reset its index to Home; Progress (4,302 descendants in the tested workspace) then made the left-position animation compete with large layout passes. Keep the previous primary slot while hidden, fade across More, and move between primary tabs using compositor transform/opacity only. Visual selection responds to plain click intent before route loading; committed route remains the source for aria-current and cancels stale intent. Defer global fade measurements until after a paint opportunity; retain reduced motion. Progress uses browser-native offscreen rendering containment with expanded-unit intrinsic estimates, preserving DOM controls and data. No database changes.

## Single PDF surface from route entry (2026-12-20)

The fullscreen resource preview previously showed the generic legacy-styled media shell before protected metadata resolved or when it failed. Route known PDFs (including filename hints while MIME is pending) directly into the existing EmbedPDF surface, show loading and recovery there, and initialize the engine only after the authorized source is available. Verified MIME and owner permissions still govern the actual document and actions. Rename generic media toolbar selectors and use site theme tokens; do not introduce another PDF renderer. No database changes.

## Universal video playback (2026-12-20)

Replace native video controls with the Video.js 10.10.0 upstream video preset in a shared lazy client surface for fullscreen, quick and owned offline video files. Self-host a versioned, integrity-checked bundle with the upstream license; remove only remote playback and external branding links, preserve the upstream control UI. Source URLs and access policy remain unchanged; only verified owners receive the original-file download action. The explicit player fullscreen action does not change the default persistent site header. No database or codec/inspection changes.

## Video player compact controls and PiP lifecycle (2026-12-21)

Keep Video.js's original semantic controls, menu wiring and protected stream; adapt the pinned skin to a full-width timeline above separate playback/time and settings/PiP/fullscreen groups, with CA Progress accent and compact responsive sizing. Version the public asset independently. Native PiP must bypass visibility-driven pause while its own source video is actually presented, including WebKit presentation mode, then resume ordinary hidden-tab pause rules on exit. Closing the file still disposes playback and exits PiP; no authorization or database changes.

## In-site persistent video mini-player (2026-12-21)

Owner clarified that the primary PiP icon must minimize the entire viewer and return to the originating site page. The authenticated student layout now owns one mini-player slot scoped to the active account. Move the existing Video.js element and its authorized video into that slot, preserving playback and returning to the original route; restoring claims the same session after fresh resource authorization. A close action disposes it, new unrelated playback replaces it, and offline blob release is deferred until the session is closed. Native browser PiP remains available from the original context menu. No schema, access endpoint, or ownership changes.

## Separate file and published video surfaces (2026-12-21)

Retain one versioned Video.js native engine and one account-scoped mini-player. Student uploads (including shared, offline and quick file previews) use the neutral file presentation with owner-only file actions. Published content uses a separate watch view with accent controls, theatre mode and account/revision-scoped device-local study position, timestamps and completion. Explicit staff publication via Resources Manager records a rights reference and the verified source hash/key; sharing an upload never publishes it automatically. The catalogue and stream recheck approval, inspection, trash state, revision and authorization; changing or withdrawing content makes the published view unavailable. Additive migration 0138 creates an empty publication registry without modifying existing files. No new video is published by this release. Adaptive bitrate, cross-device study sync and authenticated production acceptance remain separate.

## Media repository review 01 — MediaCMS

Independently implement search and count-free cursor pagination over revision-pinned and permission-filtered publications. Related lesson ranking uses recorded chapter then subject, not fabricated popularity. Revalidate inspected revision and eligibility inside the publication write after R2 HEAD. Retain existing Cloudflare stack and direct-range player, defer adaptive packaging and derivative generation until isolated FFmpeg compute is available. No upstream AGPL code/assets incorporated. No schema changes.

## Media repository reviews 02 and 03 — Vidya and Marsha

Store unique browser-reported played ranges and resume snapshots in a private, revision-specific row (0139). Merge overlapping ranges without counting skipped time, use optimistic version checks and preserve newer position across devices. Add continue watching only for eligible current published revisions. Include in account export and deletion; no academic metrics, XP, study timer or verified completion derived from these observations. Keep manual completion and timestamps device-local; no GPL or MIT upstream code/assets imported. Defer transcoding infrastructure and course-ordered playback.

## MediaCMS and Marsha educational metadata

Use revision-pinned lesson details, staff-authored chapters, bounded plain WebVTT tracks and a searchable transcript; private caption access and existing learner permissions. Sequence within the recorded academic chapter, no auto-publication. Retain original source/engine; real transcode processing and derivative generation remain separate until the owner chooses infrastructure. Additive migration 0140.


### Web Worker bundle budget (2026-12-21)
Cloudflare's September 4, 2026 limit change replaces compressed upload limits with a 64 MiB uncompressed limit for Free and Paid plans ([official changelog](https://developers.cloudflare.com/changelog/post/2026-09-04-increased-worker-size-limit/)). Owner approved a 32 MiB uncompressed internal web Worker ceiling; check Wrangler's Total Upload rather than gzip. This preserves 32 MiB of platform headroom and does not change other service-specific regression budgets or require a plan upgrade. Prior deployment was blocked at 16.11 MiB total / 3.774 MiB gzip solely by the obsolete 3.75 MiB compressed ceiling. Startup and smoke checks remain mandatory.

### Universal spreadsheet preview follow-up (2026-12-22)
Keep the existing universal viewer shell, SheetJS CE and Jspreadsheet CE as the single parser/grid. Build independent read-only logic for workbook find, transient sorting/filtering, conditional formatting, bounded frozen rows, cached OOXML object previews and simple grouping. Admit inspected XLS and ordinary bounded ODS. No commercial code copied, no second engine or service, no source modification or formula execution. Full authenticated cross-format acceptance remains required; see [feature matrix](../resources/SPREADSHEET-VIEWER-FEATURE-MATRIX.md).

### Batch 3 spreadsheet presentation (2026-12-23)
Extend existing read-only SheetJS/CE viewer with bounded independent presentation helpers, native visibility, navigation, summaries, anchored drawing previews, restricted formula-based conditional styles and owner-gated browser print. Attempt isolated worker parsing with fallback; no persistent private workbook cache, no new renderer, no commercial code, no database changes. Exact office-file fidelity and authenticated browser/large-file acceptance remain separate. See feature matrix and REL-SHEET-002.

Hosted release [51249475153](https://github.com/Dellybizz/ca-progress-v2/actions/runs/51249475153) succeeded, including smoke and live build verification. Authenticated XLSX fixture opened; range D2:D4 showed count 3, sum 2152, average 717.333, formula bar retained =B2*C2; freeze controls accepted one row/column; owner print preview showed A1:F5 with correct total; two-dimensional summary produced TRUE/FALSE/blank columns and expected quantities. Original revision remained unchanged. Other cross-format, complex drawings, conditional-format visuals, actual print export, large-workbook latency and mobile acceptance remain pending.

## Spreadsheet Batch 4: bounded drawing geometry and print projection

Keep the pinned SheetJS and Jspreadsheet CE integration. Independently interpret common OOXML chart, shape and style metadata without evaluating formulas or external ranges. Include saved drawing extents only within the existing preview budget, reserve actual data dimensions, and keep separate read-only print projection with owner gating. The regression workbook exposed chart caches without values and drawings beyond last data cells. Use bounded internal references to recover cached worksheet values. No proprietary modules, second grid, database migration or permission expansion. Exact Excel complex charts, secondary axes and print pagination remain deferred.

Native CE tab changes are synchronized through the selected native header class and selection callback rather than assuming the upstream open callback supplies a numeric index. Observation is scoped to tab headers and disconnected on grid rebuild. Final hosted run 51262002490 succeeded with 1,805 passed, 2 skipped, zero failed. Direct Charts B and Charts A transitions verified in authenticated production.

## Spreadsheet Batch 5: read-only table, validation and sparkline metadata
Keep the existing pinned SheetJS and CE grid; interpret standard XLSX package-local tables, validation metadata and sparkline ranges independently. Preserve all explicit cell fills and use a simple fallback for table striping. Never execute validation formulas or allow editing; resolve sparkline sources only on visible worksheets with bounded point/count limits. Extend geometry only under the existing workbook cell budget. Fix reduced zoom by compensating the sheet surface dimensions rather than introducing another grid engine. No schema, file-storage, permission or dependency change. See feature matrix and REL-SHEET-005.

Batch 5 production run 51270299782 passed. Authenticated visual check exposed native CE CSS URL parsing and max-width issues; follow-up uses direct native cell style properties and viewport-compensated native maximum width. Bottom native tabs are an independent familiar spreadsheet layout, not a replica of another product's UI.

## Commercial-viewer regression audit
Compare the existing workbook's behavior to Excel/Google Sheets expectations while retaining CA Progress's original visual identity and common read-only viewer. Live desktop sweep confirmed representative values and tools across all 15 worksheets. Fix isolated native table sorting/filtering without disrupting merged statement headings, preserve compatible merged spans in original-coordinate transient projections, improve print stage layout and explicit field labels, isolate workbook iframe sessions on changed source/permissions. Exact commercial editor capabilities, unsupported freeze behavior for large virtualized sheets, exact print pagination and mobile/device benchmarks remain open.

Commercial regression follow-up: explicit original-coordinate summary ranges prevent unrelated worksheet sections from contaminating temporary grouping. Default to a detected table, omit its totals row, count nonempty cells, and reject columns outside the selected source range. No source mutation, editing or recalculation.

Final commercial regression release 51274042367 verified with the existing private XLSX, preserving the read-only common shell and source file. 1,813 hosted tests passed; two skipped. Desktop table filtering, summary scope, print stage and native bottom tabs accepted for tested cases; no claim of full commercial editor parity.

## Spreadsheet commercial fidelity follow-up (Batch 6)
Implement bounded paper-page projection from actual worksheet row/column geometry, named print range, saved paper/margins/orientation/scale, fit options, manual breaks and page order. Render supported anchored drawings into page-clipped images, reuse the chart renderer, and retain owner-only printing. Native chart value-axis IDs now select independent scales and stacking domains, with saved bounds, major units and percentage labels. Benchmark diagnostics are owner-only, ephemeral and contain geometry/timing, not cell contents. No new dependency, source modification, schema, or permission change. Browser/Excel exact print parity, theme and advanced chart formatting, virtualized frozen rows, XLS/ODS presentation, device benchmarks and editor/recalculation acceptance are still open.

Real regression fixture chart XML inspection exposed numeric scatter/bubble value axes serialized vertical-first, horizontal-second. Select numeric axes by saved position rather than array index, falling back only if position absent. 73 focused local tests pass.


## Design unification 1.01 / 1.02 — 2026-12-26
Official Tailwind CSS v4.1.18 and PostCSS adapter are locked as build-only dependencies. The generated prefixed utility theme consumes the single CA Progress token registry; no external default palette, Preflight, CDN or competing config. Preserve the current compatibility cascade and scoped feature CSS while new feature work uses shared primitives and named utilities. The reviewed global entrypoint manifest and automated guard constrain global additions. The 1.01 hosted run 51959495978 failed six tests; audit and repair all complete first-party CSS inventory and equivalent token assertions before release. 54 focused tests pass including compilation of the real root CSS and prior failing regressions; hosted acceptance and device visual check pending. No database impact.
