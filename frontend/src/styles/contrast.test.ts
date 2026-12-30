/** Spec 2.4: text meets WCAG AA (4.5:1) on the fill it sits on, in light and in dark mode. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { STAGES } from "../lib/stages";

type Rgb = [number, number, number];

const css = fs.readFileSync(path.join(__dirname, "tokens.css"), "utf8");

function tokensIn(selector: string): Record<string, string> {
  const block = css.split(`${selector} {`)[1]?.split("}")[0];
  if (!block) throw new Error(`tokens.css has no ${selector} block`);
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
}

function luminance(color: Rgb) {
  const linear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = color.map((c) => linear(c / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const pairs: [string, string][] = [
  ["ink", "panel"],
  ["ink", "bg"],
  ["ink", "raised"],
  ["ink", "hover"],
  ["ink", "raspberry-tint"],
  ["ink", "button-hover"],
  ["ink", "control-hover"],
  ["ink-muted", "panel"],
  ["ink-muted", "bg"],
  ["ink-muted", "raised"],
  ["ink-muted", "hover"],
  ["ink-muted", "raspberry-tint"],
  ["sea-green-ink", "panel"],
  ["sea-green-ink", "bg"],
  ["marigold-ink", "panel"],
  ["coral-ink", "panel"],
  ["cerulean-ink", "panel"],
  ["cerulean-ink", "bg"],
  ["raspberry-ink", "panel"],
  ["raspberry-ink", "raspberry-tint"],
  ["white", "cerulean-fill"],
  ["white", "raspberry-fill"],
  ["white", "raspberry-fill-hover"],
  ["on-fill", "sea-green"],
  ["on-fill", "sea-green-hover"],
  ["on-fill", "marigold"],
  ["on-fill", "coral"],
  ["on-fill", "sea-mist"],
  ["white", "band"],
  ["sea-mist", "band"],
  ["band-late", "band"],
];

/** The token behind a stage color, such as "sea-green" in "var(--sea-green)". */
const tokenOf = (reference: string) => reference.slice("var(--".length, -1);
const stages = STAGES.map((s) => [s.name, tokenOf(s.textColor), tokenOf(s.fill)]);

describe.each(["light", "dark"])("in %s mode", (mode) => {
  const tokens = () => ({ ...tokensIn(":root"), ...(mode === "dark" && tokensIn('[data-theme="dark"]')) });

  function solid(token: string): Rgb {
    const hex = tokens()[token]?.match(/^#([0-9a-f]{6})$/i);
    if (!hex) throw new Error(`--${token} isn't a solid color`);
    return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as Rgb;
  }

  /** What shows when the see-through color of `token`, such as `rgb(0 0 0 / 15%)`, lies over `under`. */
  function blended(token: string, under: Rgb): Rgb {
    const parts = tokens()[token]?.match(/^rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)$/);
    if (!parts) throw new Error(`--${token} isn't a see-through color`);
    const alpha = Number(parts[4]) / 100;
    return under.map((c, i) => Number(parts[i + 1]) * alpha + c * (1 - alpha)) as Rgb;
  }

  test.each(pairs)("--%s on --%s is at least 4.5:1", (text, fill) => {
    expect(contrast(solid(text), solid(fill))).toBeGreaterThanOrEqual(4.5);
  });

  test.each(stages)("%s tag text on its fill", (_name, text, fill) => {
    expect(contrast(solid(text), solid(fill))).toBeGreaterThanOrEqual(4.5);
  });

  test.each(stages)("%s column header text on its count pill", (_name, text, fill) => {
    const pill = blended(text === "white" ? "count-on-dark" : "count-on-light", solid(fill));
    expect(contrast(solid(text), pill)).toBeGreaterThanOrEqual(4.5);
  });
});
