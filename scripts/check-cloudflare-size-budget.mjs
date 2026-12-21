import { spawn } from "node:child_process";
import {fileURLToPath} from "node:url";
import {parseWorkerBundleMiB} from "./worker-bundle-size.mjs";

const args = process.argv.slice(2);
const configIndex = args.indexOf("--config");
const budgetIndex = args.indexOf("--budget-mib");
const config = configIndex >= 0 ? args[configIndex + 1] : null;
const budgetMiB = budgetIndex >= 0 ? Number(args[budgetIndex + 1]) : 2.7;
const measurement = args.includes("--uncompressed") ? "uncompressed" : "compressed";
if (!Number.isFinite(budgetMiB) || budgetMiB <= 0) throw new Error("--budget-mib must be a positive number.");

const wranglerArgs = ["deploy", "--dry-run"];
if (config) wranglerArgs.push("--config", config);

const child = spawn(process.execPath, [fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js",import.meta.url)),...wranglerArgs], { stdio: ["ignore", "pipe", "pipe"], env: process.env });
let output = "";
for (const stream of [child.stdout, child.stderr]) {
  stream.on("data", (chunk) => {
    const text = chunk.toString();
    output += text;
    process.stdout.write(text);
  });
}

const exitCode = await new Promise((resolve,reject) => {child.on("error",reject);child.on("close",resolve);});
if (exitCode !== 0) process.exit(Number(exitCode) || 1);

const measuredMiB = parseWorkerBundleMiB(output, measurement);
if (measuredMiB === null) {
  console.error(`[cloudflare-size] Could not find Wrangler ${measurement} size in dry-run output.`);
  process.exit(1);
}
const label = config || "main OpenNext Worker";
console.log(`[cloudflare-size] ${label}: ${measuredMiB.toFixed(3)} MiB ${measurement}; budget ${budgetMiB.toFixed(2)} MiB.`);
if (measuredMiB > budgetMiB) {
  console.error(`[cloudflare-size] FAIL: ${label} exceeds the repository budget. Split or trim code before deployment instead of consuming the platform hard limit.`);
  process.exit(1);
}
console.log(`[cloudflare-size] PASS: ${label} remains below the repository budget.`);
