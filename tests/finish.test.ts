import { expect, it } from "vitest";
import { unclearReason } from "../lib/output";
import { sample } from "../lib/sample";
import { items, start } from "../lib/state";

const bakery = items(start(sample));
it.each([
  ["My sister thinks we should add a blog", /suggested/],
  ["मेरा भाई बोल रहा है ब्लॉग भी बनाओ", /suggested/],
  ["Can it be ready by the 16th?", /month/],
  ["Would Tuesday work?", /question/],
  ["Maybe next month", /considering/],
  ["If we have the photos", /condition/],
  ["quickly", /date/],
  ["something unusual", /open/],
] as const)("explains why %s needs a decision", (text, reason) => {
  const deadline = bakery.find((i) => i.id === "deadline")!;
  expect(unclearReason({ ...deadline, quotes: [{ ...deadline.quotes[0], text }] })).toMatch(reason);
});
it("gives reasons only for unclear items", () => {
  expect(bakery.map(unclearReason).filter(Boolean)).toEqual([
    "These words could describe different styles.",
    "These words give no date.",
  ]);
});
