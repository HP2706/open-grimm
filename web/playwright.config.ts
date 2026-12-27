import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    baseURL: process.env.GRIMM_BASE_URL || "http://127.0.0.1:3030",
    launchOptions: { executablePath: process.env.CHROMIUM || undefined },
    viewport: { width: 1440, height: 900 },
  },
});
