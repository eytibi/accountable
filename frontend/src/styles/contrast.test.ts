/** Spec 2.4: text tokens meet WCAG AA (4.5:1) on the fills they sit on. */
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { STAGES } from "../lib/stages";

const css = fs.readFileSync(path.join(__dirname, "tokens.css"), "utf8");
const tokens = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const pairs: [string, string][] = [
  ["ink", "panel"],
  ["ink", "bg"],
  ["ink-muted", "panel"],
  ["ink-muted", "bg"],
  ["sea-green-ink", "panel"],
  ["sea-green-ink", "bg"],
  ["marigold-ink", "panel"],
  ["coral-ink", "panel"],
  ["cerulean-ink", "panel"],
  ["raspberry-ink", "panel"],
  ["raspberry-ink", "raspberry-tint"],
  ["white", "cerulean-fill"],
  ["white", "raspberry-fill"],
  ["ink", "sea-green"],
  ["ink", "marigold"],
  ["ink", "coral"],
  ["ink", "sea-mist"],
  ["white", "band"],
  ["sea-mist", "band"],
  ["band-late", "band"],
];

test.each(pairs)("--%s on --%s is at least 4.5:1", (text, fill) => {
  expect(tokens[text], text).toBeDefined();
  expect(tokens[fill], fill).toBeDefined();
  expect(contrast(tokens[text], tokens[fill])).toBeGreaterThanOrEqual(4.5);
});

test.each(STAGES.map((s) => [s.name, s.textColor, s.fill]))("%s tag text on its fill", (_name, text, fill) => {
  expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
});
