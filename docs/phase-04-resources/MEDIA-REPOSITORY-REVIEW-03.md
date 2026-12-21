# Media repository review 03 — Marsha
Source: https://github.com/openfun/marsha (master dcab5db4d4a31969f117e44367456cc5ddcc74d0; MIT).
Read README, actor/organization ADR, video/playlist models, video permission API, transcode callback and VideoXAPIStatement. No code/assets imported.
| Pattern | CA Progress decision |
|---|---|
| Unique watched-segment progress | Implement native played interval union; bounds and optimistic server merge, distinct from resume position and manual completion. Client observations are not academic proof. |
| xAPI video events | Do not add per-event tracking now; lean snapshots, account-private, manual study completion remains separate. |
| Instructor/admin/learner permissions, playlist access | Preserve existing capability matrix and explicit revision publication. Candidate for future course-specific publishing. |
| Direct source upload, async PeerTube runner, ready/error state and temporary cleanup | Strong architecture; combine with MediaCMS profiles and Vidya resource limits, not three separate stacks. Requires provisioning. |
| HLS/DASH, actual quality selection | Deferred until outputs can be verified and access controlled. |
| Captions/transcripts/WebVTT, accessibility | Recommend private derivative validation, keyboard and caption support, transcript search. |
| Live webinar, recording, replay, shared documents | Later, only if requested; no new paid services provisioned. |
| LTI integration, portability, retention rules | Potential integration of authorized course content and lifecycle; no immediate need for external LMS. |
| AWS/Scaleway/Django migration | Not adopted; retain Cloudflare/R2/D1. |
Private coverage is based on browser reports, not trusted proctoring or rewards. Limit each snapshot to 128 disjoint intervals, no fake coverage from seeks/replays; cross-device union with conditional version write. Manual completion and timestamps remain device-local. Five focused SQLite/logic tests passed; real authenticated multi-device playback not yet verified.
