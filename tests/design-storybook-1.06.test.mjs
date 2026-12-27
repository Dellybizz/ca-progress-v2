import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";

const read = path => readFileSync(path, "utf8");
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);
test("Storybook uses upstream framework, addons and native browser tests", () => {
  const pkg = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  for (const name of ["storybook", "@storybook/nextjs-vite", "@storybook/addon-docs", "@storybook/addon-a11y", "@storybook/addon-vitest", "vitest", "@vitest/browser-playwright", "playwright", "vite"]) {
    assert.match(pkg.devDependencies[name], /^\d+\.\d+\.\d+$/);
    assert.equal(lock.packages[""].devDependencies[name], pkg.devDependencies[name]);
    assert.equal(lock.packages["node_modules/" + name].version, pkg.devDependencies[name]);
  }
  const config = read(".storybook/main.ts");
  assert.match(config, /framework: "@storybook\/nextjs-vite"/);
  assert.match(config, /public\/assets\/v1/);
  assert.match(read(".storybook/vite.config.ts"), /publicDir: false/);
  assert.match(read("vitest.storybook.config.ts"), /storybookTest/);
  assert.match(pkg.scripts["build-storybook"], /storybook-static/);
  assert.match(read(".gitignore"), /storybook-static\//);
});
test("Preview uses the production styling and appearance contract", () => {
  const preview = read(".storybook/preview.tsx");
  assert.match(read(".storybook/preview-utilities.css"), /@reference "\.\.\/app\/styles\/framework\.css"/);
  for (const required of ["../app/globals.css", "createAppearanceController", "themeOptions", "accentOptions", "densityOptions", "ca-progress:storybook:appearance", 'test: "error"']) assert.ok(preview.includes(required), required);
});
test("All shared UI modules have stories importing their production implementation", () => {
  const files = [...walk("stories"), ...walk("components"), ...walk("app")].filter(path => /\.stories\.tsx?$/.test(path));
  const imports = new Set(files.flatMap(path => [...read(path).matchAll(/from\s+["'](\.[^"']+)["']/g)].map(match => resolve(dirname(path), match[1]).replace(/\.[jt]sx?$/, ""))));
  for (const path of readdirSync("components/ui").filter(path => /\.tsx$/.test(path) && !/\.stories\.tsx$/.test(path))) {
    assert.ok(imports.has(resolve("components/ui", path.replace(/\.tsx$/, ""))), `Add a production-component story for ${path}`);
  }
});
