import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import path from "node:path";
import {hasCurrentBuild} from "./cloudflare-build-state.mjs";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workerPath = path.join(root, ".open-next", "worker.js");
const assetsPath = path.join(root, ".open-next", "assets");
function safeStat(target) {try{return statSync(target);}catch{return null;}}

function hasFreshOpenNextOutput() {
  const worker = safeStat(workerPath);
  const assets = safeStat(assetsPath);
  if (!worker?.isFile() || !assets?.isDirectory()) return false;
  return hasCurrentBuild(root);
}

if (hasFreshOpenNextOutput()) {
  console.log("[cloudflare-build] Reusing fresh OpenNext output.");
  process.exit(0);
}

console.log("[cloudflare-build] OpenNext output is missing or stale; building before Wrangler deploy.");
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const result = spawnSync(npmCommand, ["run", "cf:build"], {
  shell: process.platform === "win32",
  cwd: root,
  env: process.env,
  stdio: "inherit",
});

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const worker = safeStat(workerPath);
const assets = safeStat(assetsPath);
if (!worker?.isFile() || !assets?.isDirectory()) {
  console.error("[cloudflare-build] OpenNext build completed without the required worker/assets output.");
  process.exit(1);
}
