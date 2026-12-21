// Wrangler's Total Upload is the uncompressed upload size; gzip is diagnostic.
// Cloudflare raised the platform limit to 64 MiB uncompressed on 2026-09-04.
export function parseWorkerBundleMiB(output, measurement = "uncompressed") {
  const pattern = measurement === "uncompressed"
    ? /Total Upload:\s*([\d.]+)\s*(KiB|MiB|KB|MB)\b/gi
    : /(?:gzip|compressed)(?:\s+size)?\s*[:=]?\s*([\d.]+)\s*(KiB|MiB|KB|MB)\b/gi;
  const match = [...output.matchAll(pattern)].at(-1);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value < 0) return null;
  const divisor = /^(mib|mb)$/i.test(match[2]) ? 1 : 1024;
  return value / divisor;
}
