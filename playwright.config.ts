import { defineConfig, devices } from "@playwright/test";
import registry from "./e2e/flows.json";

/** Flows that only make sense with a keyboard and a big screen (the 3D room); see e2e/flows.json. */
const desktopOnly = registry.flows.filter((f) => "desktopOnly" in f && f.desktopOnly).map((f) => `**/${f.id}.spec.ts`);
/**
 * Flows that sign in and post (P2.10): they need a local Supabase (CI's "Posting with Supabase" job sets E2E_SUPABASE
 * and its keys). Elsewhere they are left out, so `npm run test:e2e` never writes to the hosted project.
 */
const needsSupabase = registry.flows
  .filter((f) => "needsSupabase" in f && f.needsSupabase)
  .map((f) => `**/${f.id}.spec.ts`);
const withSupabase = !!process.env.E2E_SUPABASE;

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
  testIgnore: withSupabase ? [] : needsSupabase,
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  // The JSON report feeds `npm run test:check -- --report` (flaky and slow tests, time per flow).
  reporter: CI
    ? [["github"], ["html", { open: "never" }], ["json", { outputFile: "test-results/e2e.json" }]]
    : [["list"], ["json", { outputFile: "test-results/e2e.json" }]],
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
    { name: "phone", use: { ...devices["Pixel 7"] }, testIgnore: [...desktopOnly, ...(withSupabase ? [] : needsSupabase)] },
  ],
  webServer: {
    command: CI ? "npm run start" : "npm run dev",
    port: PORT,
    reuseExistingServer: !CI,
    timeout: 120_000,
  },
});
