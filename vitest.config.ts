import path from "node:path";
import { defineConfig } from "vitest/config";

/** Unit tests: pure logic in src/lib, each test file next to the module it tests (see docs/TESTING.md). */
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
