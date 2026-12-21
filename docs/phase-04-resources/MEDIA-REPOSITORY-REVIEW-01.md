# Media repository review 01 — MediaCMS
Reviewed https://github.com/mediacms-io/mediacms (main, AGPL-3.0). Independent implementation only; no upstream code or assets imported. Reference: files/views/media.py, files/models/encoding.py, files/tasks.py, files/models/playlist.py, files/views/media_auth.py, docs/transcoding.md, docs/media_permissions.md and docs/superpowers/specs/2026-08-25-video-preview-design.md.

## Adaptation inventory
| Pattern | Decision |
|---|---|
| Permission-filtered media search, count-free pagination | Implemented: D1-bound literal multiword query over published title, description and author, 24 results plus one for stable keyset continuation. Existing access predicate remains authoritative. |
| Visibility and processing eligibility before listing | Existing publication checks retained; conditional SQL publication revalidates eligibility and the inspected hash/key/etag after R2 HEAD. |
| Taxonomy-based discovery | Implemented: related published lessons in same chapter first, then same subject; exclude current, private, stale or withdrawn records. No suggestions for unclassified content. |
| Encoding profile lifecycle and retries | Recommend dedicated FFmpeg/ffprobe compute service, queue jobs per source revision and output profile, verified outputs, cancellation/retry, atomic manifest activation. No fake or unserved output profiles. |
| Adaptive bitrate HLS | Recommend source-aligned renditions, authenticated playlists/segments, no upscale by default, maintain direct range playback until packaged version verified. Requires compute and budget approval. |
| Thumbnail, scrubbing sprite and hover preview | Recommend independently generated revision-bound derivatives (sample throughout video), lazy load, honor reduced motion and bandwidth. Requires backend transcode service. Current cards intentionally use placeholder play icon; not actual thumbnails. |
| Ordered playlists | Recommend course/subject/chapter lesson sequence with ordered positions and permission checks on every entry. Student personal playlists separate. |
| Chapters/subtitles | Recommend authored timestamps, WebVTT tracks, transcript search and seekible chapter markers. No fabricated metadata. |
| Resumable upload | Examine current upload rules before implementing larger multipart/chunked video publishing; use private R2, bounded transfer and staged verification. |
| RBAC, direct permissions | Existing CA Progress authorization retained; never inherit MediaCMS public/unlisted semantics for student file uploads. |
| Django, PostgreSQL, Celery, Redis, Nginx | Not adopted; would duplicate existing Cloudflare/D1/R2 stack. |
| Comments, likes, view counts | Defer until requested; study-focused features take priority. |

## Acceptance
No migration, no new dependencies, no media files changed, no student content published. Local Node SQLite tests: 5 passed, including literal search, private/stale/trash/withdrawn exclusions, 60-item equal-timestamp pagination, taxonomy ranking, and conditional publication race. Full release gates and authenticated browser check pending. Prototype is illustrative, not evidence of shipped transcoding.
