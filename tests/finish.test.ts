import { expect, it, vi } from "vitest";
import { beforeQuote, unclearReason } from "../lib/output";
import { sample } from "../lib/sample";
import { change, items, remove, start } from "../lib/state";
import { readingGuard } from "../lib/server/readings";
import { split } from "../lib/split";
import type { Review } from "../lib/contract";
import { second } from "../lib/server/second";
import * as model from "../lib/server/model";
import { mergeRepeatedCounts } from "../lib/server/claims";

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
it("lets a goal or a page list name each need without its details", () => {
  const fits = scope("No online shop please.", [
    "The client needs a class booking page.",
    "The client needs a gallery with 12 photos.",
  ]);
  expect(fits("Home, class booking, gallery", "pages")).toBe(true);
  expect(fits("Class bookings and gallery showcase", "goal")).toBe(true);
  expect(fits("Home, gallery, about", "pages")).toBe(false);
  expect(fits("Attract local visitors", "goal")).toBe(false);
  expect(fits("Home, class booking, gallery, shop", "pages")).toBe(false);
  expect(fits("Class booking and gallery", "features")).toBe(false);
});
it("splits one claim into its needs", () => {
  const fits = scope("", ["The client wants a menu, a map and a contact form"]);
  expect(fits("Menu and map", "pages")).toBe(false);
  expect(fits("Menu, map, contact form", "pages")).toBe(true);
});
it("keeps client exclusions out of comparisons, even when no fact was extracted", () => {
  const fits = scope("Client: No blog.\nMe: No gallery.", []);
  expect(fits("Gallery with blog posts", "goal")).toBe(false);
  expect(fits("Gallery", "goal")).toBe(true);
});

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

function repeated(text: string, detail: string, count: string) {
  const spans = split(text).spans;
  return {
    ...sample,
    text,
    spans,
    vague: [],
    questions: [],
    items: [count, detail].map((claim, i) => {
      const start = i ? text.indexOf(claim) : text.lastIndexOf(claim);
      const spanId = spans.find((s) => s.start <= start && start < s.end)!.id;
      return {
        ...sample.items[1],
        claim,
        id: String(i),
        quotes: [{ text: claim, spanId, start, end: start + claim.length }],
      };
    }),
  };
}
it("merges a repeated count, keeping both exact quotes and the weaker support", () => {
  const detail = "gallery with 12 photos";
  const review = repeated("Add a " + detail + ".", detail, "12 photos");
  review.items[0].support = "weak";
  mergeRepeatedCounts(review);
  expect(review.items).toHaveLength(1);
  expect(review.items[0]).toMatchObject({
    claim: detail,
    support: "weak",
    quotes: [{ text: detail }, { text: "12 photos" }],
  });
});
it("keeps separately quoted counts and different amounts apart", () => {
  for (const detail of ["gallery with 12 photos", "gallery with 112 photos"]) {
    const review = repeated(
      "Add a " + detail + ". Print 12 photos.",
      detail,
      "12 photos",
    );
    mergeRepeatedCounts(review);
    expect(review.items).toHaveLength(2);
  }
});

it("shows the first open topics, following the question order and edits", () => {
  const initial = start(sample);
  expect(beforeQuote(initial)).toEqual(["Main goal", "Deadline"]);
  const goal = bakery.find((i) => i.id === "goal")!;
  const settled = change(initial, goal, "decision", goal.topic, "A menu", "")!;
  expect(beforeQuote(remove(settled, "deadline"))).toEqual([
    "Who provides text, logo and photos",
    "Visual style",
  ]);
  const closed = {
    ...initial,
    deleted: bakery.filter((i) => !i.value).map((i) => i.id),
  };
  expect(beforeQuote(closed)).toEqual([]);
});

import { questions as rankedQuestions } from "../lib/server/rank";
import { fallback } from "../lib/server/fallback";
it.each([
  ["Besides the blog, what features do you need?", ["Gallery", "Payments"]],
  ["What should be on the blog?", ["News", "Stories"]],
  ["What should the site include?", ["Blog plus payments", "Gallery"]],
  ["What should the site include?", ["Blog and shop", "Blog and gallery"]],
] as const)(
  "replaces assumed scope in questions and choices: %s",
  (question, choices) => {
    const open = sample.items.find((i) => i.id === "goal")!;
    const [q] = rankedQuestions(
      [open],
      new Map([["goal", "goal"]]),
      "website",
      new Map([["goal", { question, choices: [...choices] }]]),
    );
    expect(q.text).toBe("What should visitors do first?");
    expect(q.options.map((o) => o.text).join(" ")).not.toMatch(/blog/i);
  },
);
it("asks whether to include a reported Hindi suggestion, even if the model clipped the quote", async () => {
  const { check } = await import("../lib/server/check");
  const text = "मेरा भाई बोल रहा है ब्लॉग भी बनाओ";
  const keys = new Map<string, string>();
  const result = check(
    text,
    split(text).spans,
    {
      client: "",
      website: true,
      facts: [],
      vague: [],
      relevant: [],
      unclear: [
        {
          topic: "Blog",
          decision: "features",
          spanId: "S1",
          quote: "ब्लॉग",
          section: "features",
        },
      ],
    },
    undefined,
    keys,
  );
  const list = rankedQuestions(
    result.items,
    keys,
    "website",
    new Map([
      [
        "features",
        {
          question: "Besides the blog, what features do you need?",
          choices: ["Shop", "Gallery"],
        },
      ],
    ]),
  );
  expect(list.find((q) => q.itemId === "features")?.text).toBe(
    "Should we include this suggestion? “" + text + "”",
  );
});
it("does not turn a tentative fallback feature into a given", () => {
  const review = fallback("Need a website. Maybe a blog.");
  const q = review.questions.find((q) => q.itemId === "features");
  expect(q?.text).toBe("What should people be able to do on the site?");
});
