# Revised Phase 4.04 — Resource Library integration

The candidate starts from the released Phase 4.03 commit `d8cbea7`. The catalogue and weightage page keep the existing global navigation. My Study Files continues to use its own route and data. Phase 4.04 changes the Resources presentation and academic read models. Database migrations and API contracts are unchanged.

## Changes and visual verification

| Area | Result |
| --- | --- |
| Materials | Academic Materials and Academic Weightage are visible at the top of the resource filters. The category rail and subject tabs scroll independently on narrow screens. Categories have readable names, filter and search controls have visible keyboard focus, and compact actions retain distinct view, download and original-source names. |
| PDF access | The existing reader, authorised downloads and safe source links remain in place. Catalogue topic and chapter facets use the published file's source lineage. A superseded or unpublished revision cannot contribute facets just because it belongs to the same document. |
| Weightage | Normalise printed labels when reconciling marked parent and child items. Withhold complete coverage for duplicated or detached structure. Ignore marks from unavailable papers. Roll concept links up to their containing topic when it is known, so a topic and its own concept do not absorb the same marks as separate topics. |
| Evidence links | Distribution rows cite the source PDF rather than opening Practice. Preserve a physical page deep link when the published file is the same original that anchors the occurrence. An approved edition can have different page offsets, so its link opens the released PDF without a guessed page. |
| Scope | The academic pages use published metadata and verified academic evidence. They add no student tracking, recommendations, private workspace, generation interface, or Practice and Test controls. |

Chromium rendered actual catalogue and weightage components with labelled synthetic data at desktop width (1440 px, light) and mobile width (390 px, dark). These are component captures. Hosted navigation and authenticated staff interaction still require a deployed candidate. Checks covered viewport overflow, catalogue search focus and typing, separate answer actions, the attempt matrix's Unknown state, and source-only evidence links. The visual review moved Academic Weightage out of the scrolling category rail after it was clipped on mobile and compacted the original and download actions.

- [Desktop catalogue](evidence-4-04/desktop-light-catalogue.png) and [mobile catalogue](evidence-4-04/mobile-dark-catalogue.png)
- [Desktop chapter weightage](evidence-4-04/desktop-light-weightage.png) and [mobile chapter weightage](evidence-4-04/mobile-dark-weightage.png)
- [Desktop topic analysis](evidence-4-04/desktop-light-topics.png) and [mobile topic analysis](evidence-4-04/mobile-dark-topics.png)

## Verification

- The native-text fixture registers, extracts and publishes a synthetic PDF. It verifies duplicate replay, excluded references, and an occurrence representing two printed marks. The actual weightage query returns four half-mark units, one available paper, and partial coverage for that occurrence. Duplicate and detached structure fixtures cannot produce complete coverage.
- The screenshot fixture has two complete papers with 16 and 20 marks, one partial paper with 22 observed marks, and one unavailable paper. Total observed marks are 58. The Accounting Standards mean is 12 marks across the two complete papers. The unavailable result is Unknown. Topic drill-down uses only its selected chapter's evidence.
- Independent answer registration and pairing, draft and active-exam denial, authorised download disposition, link-only source redirects, Practice and Test selection, and the shared Chapter Hub regression were exercised in local fixtures. The shared Study and Notes suite passed 24 checks.
- The local build stopped with Windows EPERM while Webpack created an output directory under `.next/server/app/api/planner/goals`. The broader run recorded 76 passes and four failures. All four failures were legacy ingestion checks that did not pass in the local environment, which lacks PyMuPDF, pdfplumber and Tesseract. Native prepared ingestion and the read-model reconciliation passed using the existing edge extractor.

## Release status

Phase 4.03 is the production baseline, verified by [the existing production workflow](https://github.com/Dellybizz/ca-progress-v2/actions/runs/47130271060). Phase 4.04 is a local candidate. Run clean exact-commit cloud CI, hosted desktop and mobile reader and download smoke checks, and authorised publication and arithmetic checks using permitted, reviewed question and answer PDF pairs. Reconcile a real paper's choices and chapter/topic marks to the original when complete production coverage is available. These checks are tracked in REL-026. No production records were changed.
