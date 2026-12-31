import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("Shared brand logo replaces legacy shell letters and onboarding text",()=>{for(const path of ["components/shell/app-shell.tsx","components/shell/mobile-app-bar.tsx","components/shell/public-shell.tsx","components/auth/onboarding/design-system.tsx","components/auth/onboarding/welcome.tsx"]){const source=read(path);assert.match(source,/<BrandLogo/);assert.doesNotMatch(source,/>CP<|>CA PROGRESS</);}assert.match(read("components/brand/brand-logo.tsx"),/fillRule="evenodd"/);});
test("Public branding assets and notification icon references exist",()=>{for(const p of ["horizontal.svg","dark-mode.svg","monochrome.svg","symbol.svg"])assert.match(read("public/brand/"+p),/<svg/);for(const p of ["app-icon-192.png","notification-badge.png","favicon.ico"])assert.ok(readFileSync(new URL("../public/icons/"+p,import.meta.url)).length>100);assert.doesNotMatch(read("public/sw.js"),/\/icons\/icon-192\.png/);});

test("Browsers and search crawlers have stable public favicon URLs", () => {
  const layout = read("app/layout.tsx");
  const icon = readFileSync(new URL("../public/favicon.ico", import.meta.url));
  const approvedIcon = readFileSync(new URL("../public/icons/favicon.ico", import.meta.url));
  assert.deepEqual(icon, approvedIcon);
  assert.match(layout, /icon: \{ url: "\/" \+ getAsset\("icon\.app192"\)\.source, sizes: "192x192", type: "image\/png" \}/);
});
