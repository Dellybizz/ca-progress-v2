# Phase 3.01 — Test Centre and examination navigation

Implementation complete for the local candidate. Phase 3.01 has not been deployed. Hosted signed-in verification remains open under REL-015.

## Implementation

The existing Practice route at `/practice/tests` now hosts a Test Centre dashboard and query-based views. Practice navigation adds an examination submenu inside Tests & Mocks. The global navigation, legacy `/tests` archive, `/tests/centre` catalogue and attempts, and existing Test APIs retain their URLs and ownership checks.

- Quick Tests list published chapter tests of up to 30 minutes. Multiple Chapter Tests list published subject tests with questions from more than one pinned chapter. Chapter Tests and Full Syllabus Mocks use the existing published catalogue. All four start through the existing exam endpoint.
- The PYQ and RTP/MTP entry points open the original paper shelves in Resources. Custom Tests opens the existing entitlement-gated revision generator. A configurable timed paper builder and timed launches from individual source papers are outside this package.
- Scheduled events and registration go through the existing Live Mocks interface. The dashboard selects the earliest future event for the chosen level and derives total marks from its pinned questions when available.
- Recovery links open an owned, unsubmitted, unexpired attempt. Recent results and My Results use submitted timed examinations. Test History links to the existing full attempt history and private archive.
- Tests taken counts submitted exam attempts across levels. Average and best are calculated over released objective scores with a positive pinned objective denominator, including zero scores. Private practice, missing denominators and embargoed live results do not contribute to score percentages. The selected level scopes the catalogue and schedule.

No API contract or database schema changed. The new read model returns display metadata only. Existing sign-in, attempt ownership, exam deadlines, grading and live release rules continue to govern testing.

## Verification

The 22-test focused suite passed. Its SQL fixture verifies student isolation, guest redaction, pinned marks, expiry, the scheduled event, catalogue filtering and live-score embargo. Existing regressions cover strict solutions, attempt deadlines, historical results and Practice. Changed-file lint and TypeScript were checked locally.

Chromium rendered the actual components with synthetic examination data and the Practice shell. Desktop and mobile checks covered light and dark themes, no horizontal overflow, guest empty states, the eight test-type links and keyboard disclosure. Visuals 3.01-A and 3.01-B informed the metric row, navy scheduled-exam card, two-column test types, result rows and indented Practice submenu. Long labels wrap at mobile width and the current level has its own accessible control.

- [Desktop light](centre-evidence/desktop-light-home.png) and [desktop dark](centre-evidence/desktop-dark-home.png)
- [Mobile light](centre-evidence/mobile-light-home.png) and [mobile dark](centre-evidence/mobile-dark-home.png)
- [Mobile navigation](centre-evidence/mobile-examination-navigation.png) and [guest state](centre-evidence/mobile-light-guest.png)

The signed-in hosted journey, real catalogue and scheduled mock fixtures remain to be checked under [REL-015](../release/PRE-RELEASE-CHECKLIST.md).
