import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PUBLIC_INDEXABLE_PATHS } from "../config/public-site.ts";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("only the public homepage and resource landing opt into indexing; the shared layout remains noindex", () => {
  assert.match(read("config/public-site.ts"), /PUBLIC_SITE_ORIGIN = "https:\/\/caprogress\.in"/);
  assert.deepEqual(PUBLIC_INDEXABLE_PATHS, ["/", "/resources"]);
  assert.match(read("app/layout.tsx"), /robots: \{ index: false, follow: false \}/);
  assert.match(read("app/page.tsx"), /robots: \{ index: true, follow: true \}/);
  assert.match(read("app/page.tsx"), /canonical: PUBLIC_SITE_ORIGIN/);
  assert.doesNotMatch(read("app/page.tsx"), /optionalUser|getRequestAuthContext|cookies\(/);
  assert.match(read("proxy.ts"), /request\.cookies\.has\("ca_session"\)/);
  assert.match(read("proxy.ts"), /new URL\("\/dashboard", request\.nextUrl\.origin\)/);
});
test("sitemap contains canonical public paths and alternate hosts remain excluded", () => {
  assert.match(read("app/sitemap.ts"), /PUBLIC_INDEXABLE_PATHS\.map/);
  assert.match(read("app/robots.ts"), /host !== PUBLIC_SITE_HOST/);
  assert.match(read("app/robots.ts"), /"\/api\/", "\/admin\/", "\/auth\/", "\/account\/"/);
  assert.match(read("proxy.ts"), /host === "www\." \+ PUBLIC_SITE_HOST/);
  assert.match(read("proxy.ts"), /NextResponse\.redirect\(destination, 308\)/);
  assert.match(read("proxy.ts"), /X-Robots-Tag", "noindex, nofollow"/);
  assert.match(read("proxy.ts"), /await updateAuthSession\(request\)/);
});
