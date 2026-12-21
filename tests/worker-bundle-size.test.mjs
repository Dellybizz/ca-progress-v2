import test from "node:test";
import assert from "node:assert/strict";
import {parseWorkerBundleMiB} from "../scripts/worker-bundle-size.mjs";
const report = "Total Upload: 16497.28 KiB / gzip: 3864.84 KiB";
test("web gate uses Total Upload rather than gzip size", () => {
  assert.equal(parseWorkerBundleMiB(report), 16497.28 / 1024);
  assert.ok(parseWorkerBundleMiB(report) < 32);
  assert.equal(parseWorkerBundleMiB(report, "compressed"), 3864.84 / 1024);
});
test("uncompressed ceiling fails closed on missing upload size", () => {
  assert.equal(parseWorkerBundleMiB("gzip: 100 KiB"), null);
  assert.equal(parseWorkerBundleMiB("Total Upload: 32.01 MiB / gzip: 1 MiB"),32.01);
  assert.ok(parseWorkerBundleMiB("Total Upload: 32.01 MiB / gzip: 1 MiB") > 32);
});
