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

The browser automatically adapts to network throughput. Both playback paths expose a quality selector for the actual available encodings in the player toolbar and under the video. MSE switches levels within the buffer; native HLS switches to an authorized variant playlist while restoring playback position, rate and play/pause state. Auto selects the master playlist again. There is no automatic transcode daemon or paid Stream subscription. Run the command for each published revision until a dedicated background processor is provisioned. To process an eligible My Files upload without publishing it, pass the actual inspected source resource UUID and SHA-256 with `--file` (for an active private version, use the version resource UUID). This does not change file visibility, ownership or publication status. The same generation can be reused in My Files and the published player, while the two authorization routes stay separate. HLS delivery currently authenticates every segment and reads its private readiness pointer and source head; analyze D1/R2 requests and retention costs before broad rollout. This is recorded lecture delivery, not live broadcast.
