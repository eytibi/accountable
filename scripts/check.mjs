// Runs every check and test suite. Used by `npm run check`, and by
// `npm run check:quick`, which leaves out the end-to-end tests.
import { runAll } from "./run-all.mjs";
import { e2eSuite, unitSuites } from "./suites.mjs";

const quick = process.argv.includes("--quick");

runAll([
  ["Frontend formatting (Prettier)", "check:prettier"],
  ["Frontend lint and complexity (ESLint)", "check:eslint"],
  ["Frontend types (tsc)", "check:tsc"],
  ["Backend formatting (ruff format)", "check:ruff-format"],
  ["Backend lint and complexity (ruff check)", "check:ruff"],
  ["Backend types (ty)", "check:ty"],
  ["Secrets in the git history (gitleaks)", "check:secrets-history"],
  ["Secrets in the files (gitleaks)", "check:secrets-files"],
  ...unitSuites,
  ...(quick ? [] : [e2eSuite]),
]);
