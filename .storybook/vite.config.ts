import { defineConfig } from "vite";

// Storybook serves only the explicitly registered shared assets. Do not copy
// the entire Next.js public directory or generated viewer bundles.
export default defineConfig({ publicDir: false });
