import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Phase 8 opens supported private resources inside the adaptive app shell", () => {
  const page = read("app/(student)/resources/[id]/view/page.tsx");
  const viewer = read("components/resources/resource-preview.tsx");
  assert.match(page, /getResourceDetailModel/);
  assert.match(viewer, /<UniversalPhotoViewer/);
  assert.match(viewer, /<FullscreenPdfPreview/);
  assert.match(viewer, /<UniversalSpreadsheetViewer/);
  assert.match(read("lib/resources/media-kind.ts"), /application\/pdf/);
  assert.match(read("lib/resources/media-kind.ts"), /image/);
  assert.match(viewer, /<UniversalDocumentViewer/);
  assert.match(read("components/viewers/universal-document-viewer.tsx"), /Preview is not available for this file/);
});

test("Phase 8 keeps document access signed, authorized and disposition-safe", () => {
  const access = read("app/api/resources/[id]/access/route.ts");
  const presign = read("lib/resources/r2-presign.ts");
  assert.match(access, /owner_user_id === identity\.id/);
  assert.match(access, /responseContentDisposition/);
  assert.match(access, /fileDisposition/);
  assert.match(read("lib/resources/file-disposition.ts"), /encodeURIComponent\(filename\)/);
  assert.match(presign, /response-content-disposition/);
  assert.match(presign, /response-content-type/);
});

test("Phase 8 opens saved files only from the active offline account", () => {
  const viewer = read("components/resources/resource-preview.tsx");
  const database = read("lib/offline/database.ts");
  assert.match(viewer, /getOfflineFile\(owner,id\)/);
  assert.match(database, /ownerKey\(ownerId, id\)/);
  assert.match(viewer, /loadFile\(owner,id\)/);
  assert.match(viewer, /key=\{JSON\.stringify\(\[context\.userId/);
  assert.doesNotMatch(viewer, /signedUrl|localStorage/);
});

test("Phase 8 uploads directly to R2 with progress and cancellation", () => {
  const library = read("lib/resources/transfer-client.ts") + read("components/resources/upload-panel.tsx") + read("lib/resources/transfer-coordinator.ts");
  assert.match(library, /new XMLHttpRequest\(\)/);
  assert.match(library, /xhr\.open\('PUT',url\)/);
  assert.match(library, /xhr\.upload\.onprogress/);
  assert.match(library, /this\.controller\?\.abort\(\)/);
  assert.match(library, /action:'complete'/);
});

test("Phase 8 routes official resources through verification and publishes its boundary", () => {
  const service = read("lib/resources/service.ts");
  const capabilities = read("config/mobile-feature-parity.ts");
  const status = read("docs/mobile/PHASE_8_RESOURCES_AND_DOCUMENTS.md");
  assert.match(service, /\/resources\/\$\{encodeURIComponent\(resource\.id\)\}\/open/);
  assert.match(capabilities, /id: "resources"/);
  assert.match(capabilities, /offline: "partial"/);
  assert.match(status, /Phase 9/);
});

