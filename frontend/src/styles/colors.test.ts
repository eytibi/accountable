/** Spec 2.4: tokens.css is the only place in the frontend that sets a color. */
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

const FRONTEND = path.join(__dirname, "../..");
const COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgb|hsl)a?\(/gi;

const sources = fs
  .readdirSync(path.join(FRONTEND, "src"), { recursive: true, encoding: "utf8" })
  .filter((file) => /\.(css|tsx?)$/.test(file) && !/\.test\.tsx?$/.test(file) && path.basename(file) !== "tokens.css")
  .map((file) => path.join("src", file));

test.each(["index.html", ...sources])("%s takes its colors from the tokens", (file) => {
  expect(fs.readFileSync(path.join(FRONTEND, file), "utf8").match(COLOR) ?? []).toEqual([]);
});
