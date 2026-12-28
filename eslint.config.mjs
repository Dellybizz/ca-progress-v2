import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    files: [
      "app/(student)/**/*.{ts,tsx}", "app/(admin)/**/*.{ts,tsx}",
      "components/chapter-hub/chapter-hub.tsx",
      "components/questions/editor.tsx",
      "components/resources/academic-catalogue.tsx",
      "components/resources/academic-weightage.tsx",
      "components/resources/curated-resource-admin.tsx",
      "components/study-buddy/study-buddy-workspace.tsx",
      "components/tests/pyq-intelligence.tsx",
      "components/viewers/published-video-watch.tsx",
    ],
    rules: {
      "no-restricted-syntax": ["error", {
        selector: "JSXOpeningElement[name.name='main'], JSXAttribute[name.name='role'][value.value='main']",
        message: "AppShell owns the main landmark and skip-link target. Use a div or a named section for route content.",
      }],
    },
  },
  globalIgnores(["storybook-static/**","public/viewers/pdf/**", "public/resource-preview/ocr/**", "site-native-shell/**", "workers/**/dist/**", "workers/**/dry-run/**", ".release-tmp/**", ".wrangler/**", ".next/**", ".open-next/**", "native-shell/assets/**", "native-shell/resource-preview/**", "public/resource-preview/pdfjs.mjs", "android/app/src/main/assets/public/**", "ios/App/App/public/**", "cloudflare-env.d.ts"]),
]);
