import {fileURLToPath} from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url)); const read = (path) => readFileSync(join(root, path), "utf8");

test("Phase 7 validates descriptors server-side and uses direct private R2 URLs", () => {
  const validation = read("lib/resources/validation.ts");
  const issue = read("app/api/resources/upload-url/route.ts");
  const complete = read("app/api/resources/upload-complete/route.ts");
  assert.doesNotMatch(validation, /file.size > RESOURCE_MAX_BYTES/);
  assert.match(validation, /MIME_BY_EXTENSION/);
  assert.match(validation, /magicMatches/);
  assert.match(validation, /%PDF|0x25, 0x50, 0x44, 0x46/);
  assert.match(validation, /0xff, 0xd8, 0xff/);
  assert.match(validation, /0xd0, 0xcf, 0x11, 0xe0/);
  assert.match(issue, /getResourceStorageAccess/);
  assert.match(issue, /createR2PresignedUrl/);
  assert.match(issue, /Number\.isSafeInteger\(sizeBytes\)/);
  assert.match(issue, /maxBytes: null/);
  assert.doesNotMatch(issue, /sizeBytes > RESOURCE_MAX_BYTES|FILE_SIZE_LIMIT_REACHED/);
  assert.match(issue, /crypto\.randomUUID\(\)/);
  assert.match(complete, /bucket\.head/);
  assert.match(complete, /OBJECT_SIZE_MISMATCH/);
  assert.match(complete, /OBJECT_MIME_MISMATCH/);
  assert.doesNotMatch(issue + complete, /\.storage\.from\(|admin\.storage/);
});

test("Phase 7 R2 upload persists metadata through the server-only D1 quota service", () => {
  const route = read("app/api/resources/upload-complete/route.ts");
  const billingService = read("lib/billing/service.ts");
  assert.match(route, /getHotD1Database/);
  assert.match(route, /getResourceR2Bucket/);
  assert.match(route, /createResourceMetadataWithinQuota/);
  assert.match(billingService, /import "server-only"/);
  assert.match(billingService, /createD1AdminClient/);
  assert.doesNotMatch(billingService, /createD1AdminCompatClient/);
  assert.match(billingService, /client\.from\("uploaded_resources"\)/);
  assert.match(route, /R2_NOT_CONFIGURED/);
  assert.match(route, /RESOURCE_METADATA_FAILED/);
  assert.doesNotMatch(route, /getSupabaseAdminRuntimeConfig|getSupabaseAdminConfig|@\/lib\/supabase\/admin/);
});

test("Phase 7 upload API returns stable JSON errors and checks direct-upload readiness", () => {
  const route = read("app/api/resources/upload-url/route.ts");
  assert.match(route, /function error/);
  assert.match(route, /R2_NOT_CONFIGURED|R2_SIGNING_NOT_CONFIGURED/);
  assert.match(route, /UPLOAD_DESCRIPTOR_INVALID/);
  assert.match(route, /optionalUser/);
});

test("upload drawer handles invalid receipts and retains a count-bounded device queue without a per-file size cap", () => {
  const client = read("lib/resources/transfer-client.ts");
  const queue = read("lib/resources/transfer-queue.ts");
  assert.match(client, /response\.json\(\)\.catch/);
  assert.match(client, /Upload receipt is missing/);
  assert.match(queue, /Number\.isSafeInteger\(file.size\)/);
  assert.doesNotMatch(queue, /file.size>10\*1024\*1024/);
  assert.match(queue, /saveOfflineFile/);
});

test("Phase 7 sanitizes filenames and rich note content server-side", () => {
  const validation = read("lib/resources/validation.ts");
  const notes = read("app/api/notes/route.ts");
  assert.match(validation, /normalizeFilename/);
  assert.match(validation, /sanitizeRichTextHtml/);
  assert.match(validation, /script\|style\|iframe\|object\|embed/);
  assert.match(notes, /sanitizeRichTextHtml\(rawHtml\)/);
  assert.match(notes, /richTextToPlainText\(bodyHtml\)/);
});
