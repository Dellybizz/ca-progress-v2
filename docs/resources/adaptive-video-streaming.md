# Adaptive on-demand lecture streaming

Published and verified lecture revisions can have an HLS VOD package in the existing private R2 resource bucket. Verified My Files uploads (private or approved shared) can use the same rendition package through a separate permission-checked file HLS route; unprocessed and offline files continue using their original quality. The published player prefers the pinned Apache-2.0 HLS.js browser asset for in-buffer quality selection, with native HLS as a fallback where available and the authorized original as a last resort. No FFmpeg or player library is bundled into the Cloudflare Worker.

## Processing

Run on a trusted machine with Node 22+, FFmpeg (libx264/AAC), ffprobe, adequate disk and a Cloudflare API token with D1 read and R2 object read/write permissions. Use the resource bucket and D1 database for the intended environment.

```sh
export CLOUDFLARE_ACCOUNT_ID=...
export CLOUDFLARE_API_TOKEN=... # set securely; never commit
export VIDEO_D1_DATABASE_ID=...
export VIDEO_R2_BUCKET=...
node scripts/resources/publish-video-hls.mjs RESOURCE_UUID SOURCE_SHA256
```

The tool reads the eligible published source, verifies its SHA-256 and size, encodes aligned four-second independent segments (H.264/AAC), preserves aspect ratio, generates a poster and measured variant playlists without upscaling, and uploads the readiness pointer last. A local dry run can use `node scripts/resources/package-video-hls.mjs INPUT SHA256 NEW_OUTPUT_DIRECTORY`. Current processing limit: 1 GiB input and 12 hours, with a maximum 1080p rendition. Each invocation creates an immutable generation; old or incomplete generations should be garbage-collected by an operator only after verifying they are not referenced by ready.json. Original publication and permissions are unchanged. Withdrawal or original revision replacement prevents new HLS requests.

The browser automatically adapts to network throughput. Both playback paths expose a quality selector for the actual available encodings in the player toolbar and under the video. MSE switches levels within the buffer; native HLS switches to an authorized variant playlist while restoring playback position, rate and play/pause state. Auto selects the master playlist again. No paid Stream subscription is required. The automatic transcode runner described below needs a dedicated compute host; until it is provisioned, use the manual command. To process an eligible My Files upload without publishing it, pass the actual inspected source resource UUID and SHA-256 with `--file` (for an active private version, use the version resource UUID). This does not change file visibility, ownership or publication status. The same generation can be reused in My Files and the published player, while the two authorization routes stay separate. HLS delivery currently authenticates every segment and reads its private readiness pointer and source head; analyze D1/R2 requests and retention costs before broad rollout. This is recorded lecture delivery, not live broadcast.

## Automatic background processing (migration 0141)

The persistent `video_transcode_jobs` queue is keyed by verified upload ID and source SHA-256, not publication. The dedicated Linux runner automatically discovers existing and future eligible private and approved shared uploads; published lectures are prioritized. It skips completed HLS packages that were created manually, atomically leases one job at a time, retries failures with a delay (maximum three attempts), and recovers abandoned leases. Publication is gated again immediately before the readiness pointer is written. A new source revision creates a new job. Trashed, withdrawn from eligible sharing, deleting, oversized and unverified sources are not processed. Original playback remains available.

Run on an approved dedicated compute host, with an appropriately scoped Cloudflare API token (D1 read/write and resource R2 read/write for this account), after migration 0141 has applied. Never store real credentials in the repository. For a Docker host, put the environment variables from the manual procedure in `workers/video-transcoder/transcoder.env` (gitignored and permission mode 0600), then:

```sh
docker compose -f workers/video-transcoder/compose.yaml up -d --build
```

Alternatively run `node scripts/resources/run-video-transcoder.mjs` under a trusted Linux service manager. The runner defaults to a 60-second polling interval and a two-hour maximum processing attempt; `VIDEO_POLL_SECONDS` and `VIDEO_JOB_TIMEOUT_SECONDS` configure those bounds. `--once` is suitable for a scheduled dedicated compute host; it processes at most one candidate and exits. The host must have room for the source and all encoded renditions; the sample Docker configuration limits CPU and RAM; the scratch volume is disk-backed and its capacity must be monitored, so larger jobs may exhaust resources and retain Original quality. No credentials or source filenames are printed in daemon logs. Monitor queue states in D1, retry failed jobs only after operator review, and clean unreferenced R2 generations through a separately verified retention process.

The automatic queue and runner do not themselves provision a server. Do not run production transcoding in a GitHub Actions CI job or the website Worker. Until dedicated compute is activated, the runner is not active and the existing manual encode path continues working.
