import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import {fontFaces} from './font-faces.mjs';
import { unmanagedMotion } from './motion-governance.mjs';

const root = process.cwd();
const tokenPath = "app/styles/tokens.css";
const marker = "/* END SHARED TOKENS — generated public mirror stops here. */";
const mirrorPath = "public/design/tokens.css";
const ledgerPath = "config/design/legacy-css-literals.json";
const read = path => readFileSync(join(root, path), "utf8");
const source = read(tokenPath);
const clean = value => value.replace(/\/\*[\s\S]*?\*\//g, "");
const declarations = css => [...clean(css).matchAll(/(^|[;{])\s*((?:--)?[a-z][\w-]*)\s*:\s*([^;{}]+)(?=[;}])/gim)];
function walk(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : entry.name.endsWith(".css") ? [path] : [];
  });
}
const managed = [...walk("app"), ...walk("components"), "public/viewers/spreadsheet/viewer.css"].map(path => relative(root, join(root, path)).replaceAll("\\", "/")).filter(path => path !== tokenPath && path !== "app/styles/framework.css").sort();
const reserved = new Set([...source.matchAll(/(--[\w-]+)\s*:/g)].map(match => match[1]));
const visual = /^(?:--[\w-]+|(?:min-|max-)?(?:width|height|inline-size|block-size)|(?:row-|column-)?gap|padding(?:-[\w-]+)?|margin(?:-[\w-]+)?|border(?:-[\w-]+)?|outline(?:-[\w-]+)?|background(?:-color|-image)?|color|box-shadow|fill|stroke)$/;
function literalLedger() {
  const ledger = {};
  const collisions = [];
  for (const path of managed) {
    const counts = {};
    for (const match of declarations(read(path))) {
      const [ , , property, raw] = match;
      if (reserved.has(property)) collisions.push(path + ": " + property);
      if (!visual.test(property)) continue;
      const value = raw.trim().replace(/\s+/g, " ");
      // Pixel measurements and literal colours/shadows must come from the
      // registry or be a reviewed, explicitly grandfathered geometry exception.
      // Percentages, viewport-relative geometry and dynamic values are valid.
      if (!/(?:^|[^\w.-])(?:-?\d*\.?\d+)px\b|#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\(/i.test(value)) continue;
      const signature = property + ": " + value;
      counts[signature] = (counts[signature] || 0) + 1;
    }
    if (Object.keys(counts).length) ledger[path] = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
  }
  return { ledger, collisions };
}
const expectedMirror = "/* Generated from app/styles/tokens.css. Do not edit this copy. */\n" + fontFaces + "\n\n" + source.split(marker)[0].trimEnd() + "\n";
if (!source.includes(marker)) throw Error("Canonical token boundary missing");
const motionFailures = [...managed, ...walk("apps/mobile/src")].flatMap(path =>
  unmanagedMotion(declarations(read(path)).map(([, , property, value]) => [property, value]))
    .map(signature => path + ": " + signature),
);
if (motionFailures.length) throw Error("Use central animation timing and easing tokens:\n" + motionFailures.join("\n"));
const {ledger, collisions} = literalLedger();
if (collisions.length) throw Error("Reserved design tokens are declared outside the central registry:\n" + collisions.join("\n"));
if (process.argv.includes("--sync-mirror")) {
  writeFileSync(join(root, mirrorPath), expectedMirror);
} else if (process.argv.includes("--record-reviewed-legacy")) {
  // Intentional human review only: never run this automatically to silence CI.
  writeFileSync(join(root, ledgerPath), JSON.stringify(ledger, null, 2) + "\n");
} else {
  if (read(mirrorPath) !== expectedMirror) throw Error("Public design token mirror is stale. Run npm run design:sync.");
  const allowed = JSON.parse(read(ledgerPath));
  const failures = [];
  for (const [path, counts] of Object.entries(ledger)) {
    for (const [signature, count] of Object.entries(counts)) {
      if (count > (allowed[path]?.[signature] || 0)) failures.push(path + ": " + signature + " (+" + (count - (allowed[path]?.[signature] || 0)) + ")");
    }
  }
  if (failures.length) throw Error("New unmanaged visual literals; use tokens or review a genuine geometry exception:\n" + failures.join("\n"));
  console.log("Design token governance passed for " + managed.length + " first-party CSS files.");
}
