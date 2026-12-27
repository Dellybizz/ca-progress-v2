import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { fileURLToPath } from "node:url";

// Official Storybook Vitest project integration; no custom story runner.
const executablePath = process.env.CA_STORYBOOK_CHROMIUM;
const browserProvider = () => playwright(executablePath ? { launchOptions: { executablePath } } : {});
const configDir = fileURLToPath(new URL("./.storybook", import.meta.url));
export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        plugins: [storybookTest({ configDir, initialGlobals: { theme: "light" } })],
        test: { name: "storybook-light", browser: { enabled: true, headless: true, provider: browserProvider(), instances: [{ browser: "chromium", viewport: { width: 1440, height: 900 } }] } },
      },
      {
        extends: true,
        plugins: [storybookTest({ configDir, initialGlobals: { theme: "dark", density: "compact", reduceMotion: true } })],
        test: { name: "storybook-dark-mobile", browser: { enabled: true, headless: true, provider: browserProvider(), instances: [{ browser: "chromium", viewport: { width: 390, height: 844 } }] } },
      },
      {
        extends: true,
        plugins: [storybookTest({ configDir, initialGlobals: { theme: "system", accent: "violet" } })],
        test: { name: "storybook-system-tablet", browser: { enabled: true, headless: true, provider: browserProvider(), instances: [{ browser: "chromium", viewport: { width: 820, height: 1024 } }] } },
      },
    ],
  },
});
