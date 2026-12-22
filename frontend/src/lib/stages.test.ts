import { expect, test } from "vitest";
import { OPEN_STAGES, STAGES, isOpenStage, probabilityFor } from "./stages";

test("stage order and probabilities match the spec", () => {
  expect(STAGES.map((s) => [s.key, s.name, s.probability])).toEqual([
    ["new", "New", 5],
    ["qualified", "Qualified", 20],
    ["proposal", "Proposal", 45],
    ["negotiation", "Negotiation", 70],
    ["won", "Won", 100],
    ["lost", "Lost", 0],
  ]);
  expect(probabilityFor("negotiation")).toBe(70);
});

test("colors follow concern 3", () => {
  const colors = Object.fromEntries(STAGES.map((s) => [s.key, s.color]));
  expect(colors).toEqual({
    new: "#CDD8DB",
    qualified: "#118AB2",
    proposal: "#FFC145",
    negotiation: "#F78C6B",
    won: "#06D6A0",
    lost: "#EF476F",
  });
});

test("text on each fill follows the brand: white on Cerulean and Raspberry, Midnight elsewhere", () => {
  const text = Object.fromEntries(STAGES.map((s) => [s.key, s.textColor]));
  expect(text).toEqual({
    new: "#073B4C",
    qualified: "#FFFFFF",
    proposal: "#073B4C",
    negotiation: "#073B4C",
    won: "#073B4C",
    lost: "#FFFFFF",
  });
});

test("open stages", () => {
  expect(OPEN_STAGES).toEqual(["new", "qualified", "proposal", "negotiation"]);
  expect(isOpenStage("won")).toBe(false);
  expect(isOpenStage("proposal")).toBe(true);
});
