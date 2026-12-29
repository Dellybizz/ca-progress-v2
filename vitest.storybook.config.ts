import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { fileURLToPath } from "node:url";
import { viewportWidths } from "./lib/design/responsive";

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
      {
        extends: true,
        plugins: [storybookTest({ configDir, tags: { include: ["responsive-boundary"] }, initialGlobals: { theme: "light" } })],
        test: {
          name: "storybook-responsive-boundaries",
          browser: {
            enabled: true, headless: true, provider: browserProvider(),
            instances: [{ browser: "chromium" as const, name: "compact-phone", viewport: {width:320,height:640} }, ...(["tablet", "desktop", "wide"] as const).flatMap(role => [-1, 0].map(offset => ({
              browser: "chromium" as const, name: role + (offset ? "-below" : "-at"),
              viewport: { width: viewportWidths[role] + offset, height: 900 },
            })))],
          },
        },
      },
    ],
  },
});

