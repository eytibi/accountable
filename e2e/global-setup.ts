import { execFileSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(__dirname, "..");
export const E2E_DB = path.join(root, "data", "e2e.db");

/**
 * Reloads the sample data into the test database, so every run starts from
 * the same data. Playwright has already started the test servers by now, so
 * the file is never deleted: the seed deletes and reloads rows in one
 * transaction instead (R-RUN-4).
 */
export function reseed() {
  execFileSync("uv", ["run", "python", "-m", "app.seed"], {
    cwd: root,
    env: { ...process.env, ACCOUNTABLE_DB: E2E_DB },
    stdio: "pipe",
  });
}

export default function globalSetup() {
  reseed();
}
