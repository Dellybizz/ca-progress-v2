import {fileURLToPath} from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url)); const read = (path) => readFileSync(join(root, path), "utf8");
test("onboarding login uses the shared responsive foreground panel",()=>{const css=read("components/auth/onboarding/onboarding.css"),account=read("components/auth/onboarding/accounts.css");assert.match(css,/max-width:480px/);assert.match(css,/@media\(min-width:850px\)/);assert.match(account,/ca-account-frame/);});
test("public login copy is product-facing rather than internal phase/debug language", () => { const shell=read("components/shell/public-shell.tsx"); const login=read("components/auth/login-panel.tsx")+read("components/auth/onboarding/accounts.tsx")+read("components/auth/onboarding/provider-tile.tsx"); assert.doesNotMatch(shell,/Phase 1 UX|Phase 1 establishes/); assert.doesNotMatch(login,/Phase 2 identity|Supabase RLS|hydration|Server Components/); assert.match(login,/Continue with Google/); assert.match(login,/Continue with LinkedIn/); assert.doesNotMatch(login,/Continue as [Gg]uest|onGuest/); assert.match(login,/Remember me on this device/); assert.doesNotMatch(login,/Reviewer sign in|Reviewer username|\/auth\/reviewer/); });
test("Cloudflare deployment advertises the retired-runtime application version", () => { const workflow=read(".github/workflows/deploy-staging.yml"); assert.match(workflow,/NEXT_PUBLIC_APP_VERSION:\s*ca-progress-v2/); assert.doesNotMatch(workflow,/NEXT_PUBLIC_APP_VERSION:\s*phase-11|cloudflare-migration-phase-5/); });
