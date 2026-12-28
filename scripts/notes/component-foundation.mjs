import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

export function notesButtonCss(tokens, components) {
  const section = components.split("/* Buttons */")[1]?.split("/* Form controls */")[0];
  if (!section) throw new Error("Shared button stylesheet section is missing");
  // Resolve dependencies from the canonical light/default root without importing its
  // global reset or overriding the editor's own explicit theme choice.
  const declarations = new Map([...tokens.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+);/g)].map(match => [match[1], match[2].trim()]).reverse());
  const aliases = {
    "--color-brand": "var(--accent)",
    "--color-brand-strong": "var(--accent-hover)",
    "--color-brand-contrast": "var(--ca-notes-button-contrast, #111)",
    "--color-surface": "var(--bg-elevated)",
    "--color-surface-muted": "var(--bg-hover)",
    "--color-text": "var(--text-primary)",
    "--color-text-soft": "var(--text-secondary)",
    "--color-border": "var(--border)",
    "--color-border-strong": "var(--border-focus)",
    "--color-danger": "var(--error)",
    "--color-danger-contrast": "var(--ca-notes-button-contrast, #111)",
  };
  const required = new Map();
  const resolveToken = (key) => {
    if (required.has(key)) return;
    const value = aliases[key] ?? declarations.get(key);
    if (!value) throw new Error("Missing shared Notes component token: " + key);
    required.set(key, value);
    if (!(key in aliases)) for (const [,dependency] of value.matchAll(/var\((--[\w-]+)/g)) resolveToken(dependency);
  };
  resolveToken("--motion-instant");
  for (const [,key] of section.matchAll(/var\((--[\w-]+)/g)) resolveToken(key);
  return `:where(.ui-button) {\n${[...required].map(([key,value]) => `  ${key}: ${value};`).join("\n")}\n}\n${section}\n:root[data-reduce-motion="true"] .ui-button { transition-duration: var(--motion-instant) !important; }\n@media (prefers-reduced-motion: reduce) { .ui-button { transition-duration: var(--motion-instant) !important; } }\n`;
}

export function installNotesComponentFoundation(source) {
  const target = join(source, "src/lib/ui/ca-components");
  mkdirSync(target, { recursive: true });
  for (const name of ["Button.svelte", "component-variants.d.ts"]) cpSync(resolve("scripts/notes/ui", name), join(target, name));
  cpSync(resolve("lib/design/component-contract.ts"), join(target, "component-contract.ts"));
  // The checked TS source and adapter declaration own types; this generated third-party JS is not authored source.
  execFileSync(resolve("node_modules/.bin/esbuild"), [ resolve("lib/design/component-variants.ts"), "--bundle", "--format=esm", "--platform=browser", "--minify", "--banner:js=// @ts-nocheck -- generated dependency bundle; checked source in lib/design", "--outfile=" + join(target, "component-variants.js")], { stdio: "inherit" });
  writeFileSync(join(target, "button.css"), notesButtonCss(readFileSync(resolve("app/styles/tokens.css"), "utf8"), readFileSync(resolve("app/styles/components.css"), "utf8")));
  cpSync(resolve("docs/design/shadcn-svelte-LICENSE.txt"), join(source, "static/SHADCN-SVELTE-LICENSE.txt"));
  cpSync(resolve("docs/design/shadcn-ui-LICENSE.txt"), join(source, "static/SHADCN-UI-LICENSE.txt"));
  cpSync(resolve("public/licenses/shadcn-variant-engine-LICENSE.txt"), join(source, "static/SHADCN-VARIANT-ENGINE-LICENSE.txt"));
  for (const name of ["ConfirmDialog", "RenameDialog"]) {
    const file = join(source, "src/lib/ui/dialogs", name + ".svelte");
    let value = readFileSync(file, "utf8");
    if (!value.includes('<button class="dialog-btn" onclick={onclose}>Cancel</button>')) throw new Error("Notes dialog integration point changed: " + name);
    value = value.replace("import Dialog from '../Dialog.svelte';", "import Dialog from '../Dialog.svelte';\n  import Button from '../ca-components/Button.svelte';")
      .replace('<button class="dialog-btn" onclick={onclose}>Cancel</button>', '<Button variant="secondary" size="sm" onclick={onclose}>Cancel</Button>')
      .replace('<button class="dialog-btn primary" class:danger onclick={apply}>{confirm}</button>', '<Button variant={danger ? "danger" : "primary"} size="sm" onclick={apply}>{confirm}</Button>')
      .replace('<button class="dialog-btn primary" onclick={apply} disabled={!name.trim()}>Rename</button>', '<Button size="sm" onclick={apply} disabled={!name.trim()}>Rename</Button>');
    // The original dialog-only styles are now obsolete. Retain the Rename input CSS.
    value = value.replace(/\n  \.dialog-btn[^]*?(?=<\/style>)/, "\n");
    if (name === "ConfirmDialog") value = value.replace(/\n<style>\s*<\/style>\n?/, "\n");
    if (value.includes('class="dialog-btn')) throw new Error("Notes dialog migration incomplete: " + name);
    writeFileSync(file, value);
  }
}
