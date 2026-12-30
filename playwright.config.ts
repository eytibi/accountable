import { defineConfig } from "@playwright/test";
import { E2E_DB } from "./e2e/global-setup";

const API_PORT = 8001;
const WEB_PORT = 5174;

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.ts",
  globalSetup: "./e2e/global-setup.ts",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: !!process.env.CI,
  // CI uploads the HTML report when a run fails
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  timeout: 30_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `uv run uvicorn app.main:app --port ${API_PORT} --log-level warning`,
      url: `http://localhost:${API_PORT}/api/meta`,
      reuseExistingServer: false,
      env: { ACCOUNTABLE_DB: E2E_DB },
      stdout: "ignore",
      stderr: "pipe",
      timeout: 60_000,
    },
    {
      command: `npm run dev -w frontend -- --port ${WEB_PORT} --bypass-lock`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      // Its own cache, so it never shares pre-bundled files with the app in use.
      env: { ACCOUNTABLE_API_PORT: String(API_PORT), ACCOUNTABLE_VITE_CACHE: "node_modules/.vite-e2e" },
      stdout: "ignore",
      stderr: "pipe",
      timeout: 60_000,
    },
  ],
});
