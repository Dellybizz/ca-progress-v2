# Phase 2.08 Practice integration and verification

## Changes

- Practice navigation keeps the desktop sidebar and uses a labeled, keyboard-operable disclosure on small screens.
- The written-question player starts in a split layout on desktop, stacks work below the prompt on tablet and mobile, and puts session controls before activity history. The three answering methods share the existing Notes and private attachment state. Completion has a single action within the written method flow.
- The player's own Question Bank and Insights links block navigation while a note is dirty or an upload is in progress. Leaving the document prompts the browser when possible. Player actions show an explicit reconnect message offline.
- My Practice Notes opens the existing Notes editor with a return link. Bookmarks display a launch action when there are saved questions. Practice route errors offer retry and a route back to the overview.
- Question tables have keyboard-focusable scroll regions with accessible names. Player controls have 44px minimum touch height.

There are no new APIs or database migrations in this package. The production baseline for Phases 2.06 and 2.07 is commit `149eeca`, [release 46931888356](https://github.com/Dellybizz/ca-progress-v2/actions/runs/46931888356). Phase 2.08 has no production release recorded.

## Visual comparison

Screenshots are in [integration-evidence](integration-evidence/). The matrix contains 48 captures across desktop 1440px, tablet 820px and mobile 390px, with both mobile themes. Chromium checked both themes at all three widths, for 72 screen and theme combinations. Screenshots use rendered production components with synthetic data, shell adapters, and an editor stand-in for comparison. The SQL and Notes test suites cover persistence separately.

| Reference area | Implemented visual check |
| --- | --- |
| Overview, Bank and Smart Practice | Metrics and cards retain the reference grouping. The mobile menu exposes all destinations without horizontal scrolling. |
| Player and three methods | Desktop keeps the question and working panel side by side. Tablet and mobile stack them with the activity list after session controls. |
| Solution and comparison | Checked tables, equation rendering, final-answer emphasis and stacked personal work and model answer on mobile. |
| Insights, Notes, history and bookmarks | Checked source and relationship cards, linked working cards, resume progress, and bookmarked question rows. |
| Revision, Mistake Book and Performance | Checked due-date cards, independent evidence labels, breakdown and weekly objective accuracy bars. |

## Verification and open gates

The local regression run passed 132 tests across Practice, scoring, applicability, Notes, uploads, analytics and mobile offline sync. TypeScript and the native local-first boundary checker passed. Browser fixture checks covered keyboard opening of the navigation disclosure, switching answer views, a private-preview UI, table overflow and verified comparison. The fixture uses synthetic responses and private file stand-ins.

The local Worker build stopped on a Windows filesystem permission error while webpack created `.next/server/app/api/notes/[id]`. The exact Phase 2.08 candidate still needs a successful cloud build and release run. Signed-in production verification of real Notes autosave and return navigation, camera and PDF uploads, cross-device resume, native-device behaviour, and the live student flow remains open. See REL-014 in the [pre-release checklist](../release/PRE-RELEASE-CHECKLIST.md). The comprehensive security audit remains scheduled for final release.
