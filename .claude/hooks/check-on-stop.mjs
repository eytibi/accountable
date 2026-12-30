// Stop hook: runs `npm run check:quick` when the agent finishes a turn, and sends failures back to it.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const MAX_REPORT_CHARS = 9000; // Claude Code cuts longer hook messages short
const BLOCK = 2;

const { stop_hook_active: alreadyBlocked } = JSON.parse(readFileSync(0, "utf8"));
if (alreadyBlocked) process.exit(0); // block once only, so that it can't loop forever

const run = spawnSync("npm", ["run", "check:quick"], {
  cwd: join(import.meta.dirname, "../.."),
  encoding: "utf8",
  maxBuffer: Infinity,
  shell: process.platform === "win32",
});
if (run.status === 0) process.exit(0);

console.error(`npm run check:quick failed. Fix the code without weakening or skipping a check.
This hook won't block again this turn, so run npm run check:quick yourself before you stop. If you can't fix it, tell the user.

${failureReport(`${run.stdout}${run.stderr}${run.error ?? ""}`)}`);
process.exit(BLOCK);

/** The end of each failed step's output, where the errors are, or of all of it if no step reported a failure. */
function failureReport(output) {
  const failedSteps = [...output.matchAll(/^FAIL {2}(.+)$/gm)].map(([, name]) => name);
  const failedSections = output
    .split(/^(?==== )/m)
    .filter((section) => failedSteps.some((name) => section.startsWith(`=== ${name}: `)));
  const sections = failedSections.length ? failedSections : [output];
  const maxChars = Math.floor(MAX_REPORT_CHARS / sections.length);
  return sections.map((section) => shorten(section.trim(), maxChars)).join("\n\n");
}

function shorten(section, maxChars) {
  if (section.length <= maxChars) return section;
  const [title] = section.split("\n", 1);
  return `${title}\n[...]\n${section.slice(-maxChars)}`;
}
