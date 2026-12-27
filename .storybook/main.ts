import { fileURLToPath } from "node:url";
import type { StorybookConfig } from "@storybook/nextjs-vite";

const config: StorybookConfig = {
  framework: "@storybook/nextjs-vite",
  stories: ["../stories/**/*.stories.@(ts|tsx|mdx)", "../components/**/*.stories.@(ts|tsx|mdx)", "../app/**/*.stories.@(ts|tsx|mdx)"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y", "@storybook/addon-vitest"],
  staticDirs: [{ from: "../public/assets/v1", to: "/assets/v1" }],
  core: { disableTelemetry: true, builder: { name: "@storybook/builder-vite", options: { viteConfigPath: fileURLToPath(new URL("./vite.config.ts", import.meta.url)) } } },
};

export default config;
