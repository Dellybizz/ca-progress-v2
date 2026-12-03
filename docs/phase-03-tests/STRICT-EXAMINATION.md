# Phase 3.03 — Strict examination sessions

| Stage | Authoritative evidence |
| --- | --- |
| Ready | Frozen paper and required acknowledgement on the prepared-paper start request. |
| In progress | Owned attempt created with server start time and deadline. |
| Manually submitted | Atomic final write records the accepted response revision and submitted closure reason. |
| Expired | The database rejects changes at the deadline. An owned session read or the five-minute Worker sweep closes the attempt at the original deadline and evaluates accepted objective responses. |
| Evaluation pending | Submitted work without an objective score awaits its applicable evaluation. |
| Evaluated or released | Objective scores are available under the existing examination release policy. Live mock scores remain embargoed until publication. |

The client displays time from a server clock sample advanced by monotonic elapsed time. Polling and reconnect refresh the sample. Neither refresh nor a device clock change alters the server deadline. Staff-provisioned individual accommodations apply at the start of non-live exams. Live mocks keep a common deadline. Migration 0122 adds timestamps and closure reasons for new strict attempts without inventing historical start times.

Drafts are scoped to the attempt and tab session. Reload can recover a local draft whose revision still matches the server. A conflicting revision stops editing until the student reloads the server copy. The first successful concurrent save advances the authoritative revision. After expiry, only server-accepted responses and files count. Upload completion checks the database deadline and a failed transfer can be retried while the attempt is open.

The clock route uses authentication, ownership filtering and private no-store responses. It returns time and revision metadata. Server-side answer embargo remains in force, including review file access. Historical routes, Practice and the published live mock release flow remain in place. The browser does not supervise external resources.

The existing player offers question navigation and renders recorded original choices and instructions. Automated enforcement of original digital choice groups, an accommodation administration UI, and fully verified paper-content and grading workflows remain open under REL-017. Phase 3.04 work is separate.

The focused tests cover scoped expiry, pinned objective scoring, duplicate finalisation, closed-attempt locks and draft revision matching. Chromium exercised the displayed clock and connection states using synthetic fixtures across desktop and mobile in both themes. See desktop connected and mobile offline.
