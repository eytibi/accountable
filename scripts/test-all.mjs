// Runs every test suite. Used by `npm test`.
import { runAll } from "./run-all.mjs";
import { e2eSuite, unitSuites } from "./suites.mjs";

runAll([...unitSuites, e2eSuite]);
