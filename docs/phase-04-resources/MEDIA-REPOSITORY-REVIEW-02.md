# Media repository review 02 — Vidya
Source: https://github.com/dextify-org/vidya (main df70711f60fe4b2bd55e1a7bac0235eae198e3ce; GPL-3.0).
Read README, course/section/lecture progress models, dashboard/course controllers, HLS/transcode utilities and Player/VideoPlayer. No upstream code or assets imported.
| Pattern | CA Progress decision |
|---|---|
| Course → section → lecture | Map to existing course/subject/chapter taxonomy; ordered curated sequence requires separate publication design, not a folder scan. |
| Continue watching | Implemented: private account/revision-scoped progress and recent unfinished published videos. |
| Daily watch, streak, category analytics | Defer until actual elapsed study time is distinct from unique media coverage; never inflate existing study timer. |
| Tags/bookmarks | Existing timestamp saves retained; personal tags/notes and playlists are candidates. |
| Next/previous, expandable lecture list | Recommend with explicitly ordered course sequences. |
| HLS sessions, hardware probe with CPU fallback, bounded session count and cache expiry | Strong compute-service pattern; defer until an isolated FFmpeg runner exists. |
| Automatic folder scanning | Not fit for shared cloud student uploads; do not auto-publish private files. |
| Quality/subtitle selection | Needs actual encoded renditions and authorized subtitle tracks, already on prior inventory. |
Versioned private snapshot data is added in migration 0139; include in account exports/deletion. Five focused tests passed, hosted authenticated acceptance pending.
