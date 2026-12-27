import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  globalIgnores(["storybook-static/**","public/viewers/pdf/**", "public/resource-preview/ocr/**", "site-native-shell/**", "workers/**/dist/**", "workers/**/dry-run/**", ".release-tmp/**", ".wrangler/**", ".next/**", ".open-next/**", "native-shell/assets/**", "native-shell/resource-preview/**", "public/resource-preview/pdfjs.mjs", "android/app/src/main/assets/public/**", "ios/App/App/public/**", "cloudflare-env.d.ts"]),
]);
