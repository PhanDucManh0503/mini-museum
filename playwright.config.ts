import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for what a visitor does (docs/PLAN.md P1.7). `npm run test:e2e`
 *
 * Locally they reuse the dev server on :3000 if one is running, or start one. In CI they run against the
 * production build (`npm run build` first), which is what visitors get.
 */
const PORT = Number(process.env.PORT ?? 3000);
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    locale: "vi-VN",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        // The 3D room needs WebGL; headless Chrome has no GPU, so it draws with SwiftShader.
        launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
      },
    },
    // The visitor who scans a label stands in the room with a phone.
    { name: "phone", use: { ...devices["Pixel 7"] }, testIgnore: /gallery-3d/ },
  ],
  webServer: {
    command: CI ? "npm run start" : "npm run dev",
    port: PORT,
    reuseExistingServer: !CI,
    timeout: 120_000,
  },
});
