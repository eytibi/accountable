import { spawnSync } from "node:child_process";

/** Runs every npm script, even after one fails, then exits non-zero if any failed. */
export function runAll(steps) {
  const results = steps.map(([name, script]) => {
    console.log(`\n=== ${name}: npm run ${script} ===\n`);
    const run = spawnSync("npm", ["run", script], { stdio: "inherit", shell: process.platform === "win32" });
    return { name, ok: run.status === 0 };
  });

  console.log("\n=== Summary ===");
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `\n${failed} of ${results.length} failed.` : `\nAll ${results.length} passed.`);
  process.exit(failed ? 1 : 0);
}
