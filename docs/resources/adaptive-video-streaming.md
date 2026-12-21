# Adaptive on-demand lecture streaming

Published and verified lecture revisions can have an HLS VOD package in the existing private R2 resource bucket. Student files remain progressive byte-range playback. The published player uses native HLS where available and the pinned Apache-2.0 HLS.js browser asset elsewhere; fatal adaptive errors fall back to the authorized original. No FFmpeg or player library is bundled into the Cloudflare Worker.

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

The browser automatically adapts to network throughput; the HLS.js path exposes a manual quality selector and the actual current automatic level. Native HLS clients use their built-in adaptive selection. There is no automatic transcode daemon or paid Stream subscription. Run the command for each published revision until a dedicated background processor is provisioned. HLS delivery currently authenticates every segment and reads its private readiness pointer and source head; analyze D1/R2 requests and retention costs before broad rollout. This is recorded lecture delivery, not live broadcast.
