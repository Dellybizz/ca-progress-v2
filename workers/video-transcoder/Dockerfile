# Build from repository root. No application credentials or videos are baked in.
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY scripts/resources/package-video-hls.mjs scripts/resources/publish-video-hls.mjs scripts/resources/video-transcode-queue.mjs scripts/resources/run-video-transcoder.mjs ./scripts/resources/
USER node
ENTRYPOINT ["node","/app/scripts/resources/run-video-transcoder.mjs"]
