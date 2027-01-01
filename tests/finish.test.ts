import { expect, it, vi } from "vitest";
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
  expect(
    unclearReason({ ...deadline, quotes: [{ ...deadline.quotes[0], text }] }),
  ).toMatch(reason);
});
it("gives reasons only for unclear items", () => {
  expect(bakery.map(unclearReason).filter(Boolean)).toEqual([
    "These words could describe different styles.",
    "These words give no date.",
  ]);
});

import { readingGuard } from "../lib/server/readings";
import { split } from "../lib/split";
import type { Review } from "../lib/contract";

function scope(text: string, claims: string[]) {
  const review: Review = {
    ...sample,
    text,
    spans: split(text).spans,
    items: claims.map((claim, n) => ({
      ...sample.items[1],
      claim,
      id: String(n),
    })),
  };
  return readingGuard(review, new Map());
}

it("checks every feature in both scope readings, even without the word only", () => {
  const fits = scope("Class booking and a gallery. No payments.", [
    "The client needs class booking",
    "A gallery",
  ]);
  for (const option of [
    "Simple informational site",
    "Class booking",
    "Class gallery",
    "Gallery without class booking",
    "Gallery, class booking and UPI",
  ]) {
    expect(fits(option, "goal"), option).toBe(false);
  }
  expect(fits("Gallery and class bookings", "goal")).toBe(true);
  expect(
    fits("Book classes, view the gallery and see timetables", "features"),
  ).toBe(true);
  expect(fits("Custom lettering", "style")).toBe(true);
});
it("keeps client exclusions out of comparisons, even when no fact was extracted", () => {
  const fits = scope("Client: No blog.\nMe: No gallery.", []);
  expect(fits("Gallery with blog posts", "goal")).toBe(false);
  expect(fits("Gallery", "goal")).toBe(true);
});

import { second } from "../lib/server/second";
import * as model from "../lib/server/model";

it.each([
  ["Simple informational site", "Class booking and a gallery", false],
  ["Class booking", "A photo gallery", false],
  ["Class booking", "Class booking and payments", false],
  ["Class booking", "Class booking and a gallery", true],
] as const)("checks the full pair %s / %s", async (floor, ceiling, kept) => {
  const text = "Class booking. No online payments.";
  const review: Review = {
    ...sample,
    text,
    spans: split(text).spans,
    items: [
      { ...sample.items.find((i) => i.id === "goal")!, readings: null },
      { ...sample.items[1], id: "features", claim: "Class booking" },
    ],
  };
  const ask = vi.spyOn(model, "ask").mockResolvedValue({
    checks: [{ id: "features", support: "supported" }],
    readings: [{ id: "goal", floor, ceiling }],
    questions: [],
  });
  try {
    await second(
      review,
      () => {},
      new Map([
        ["goal", "goal"],
        ["features", "features"],
      ]),
      "website",
    );
    expect(review.items[0].readings).toEqual(kept ? { floor, ceiling } : null);
  } finally {
    ask.mockRestore();
  }
});
