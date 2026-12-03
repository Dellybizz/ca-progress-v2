# Phase 3.07 — Scheduled examinations and live standings

Staff schedule an unused, published objective mock through the existing authorised Test Centre admin panel. Enter all dates in IST. A series name groups papers. The shared start and end are separate from the paper duration. New events use a configured grace window. Zero late minutes allows entry during the scheduled start minute. The server caps each new attempt at the earlier of its individual deadline and the shared close. Legacy events keep their shared-deadline behaviour.

Registration closes at the start, and each registered student receives one attempt. Cancellation is available before the start. The waiting room displays the shared calendar window, paper duration, entry rules and server-anchored countdown. It links existing attempts for recovery. Late starts outside the grace window and cancelled events do not open the paper. Test definitions freeze on scheduling, and linked question revisions stay pinned.

An early submission does not lift the server-side answer embargo. It remains until publication, which requires the shared end and configured release time to have passed. This restriction covers CA Progress solution endpoints that use the shared strict gate. Publicly available material remains outside the site's control.

Standings rank nonblank, timely objective submissions. Equal scores share competition rank, and percentile counts strictly lower eligible scores. Retakes and self-awarded marks do not enter the standings. Students may hide their anonymous entry code while keeping their score in the cohort. Staff can record a reasoned exclusion, restoration or corrected score; reviews append to the audit trail and retain the original saved attempt. Subject topper projections are withheld after a standings review because overall corrections may change subject comparability.

The release adds migration 0125. Existing signed-in and admin access checks remain in force. Hosted checks for real accounts, frozen-paper access, privacy controls and historical correction workflows remain in REL-021.

Chromium verified the series listing, waiting room and standings in light and dark mode on desktop and mobile with synthetic fixtures. The SQL tests cover registration, early access, shared limits, frozen scheduled papers, answer embargo after early submission, ties, privacy, cancellations and correction history.
