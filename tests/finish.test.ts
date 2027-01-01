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
    "The gallery has 12 photos.",
  ]);
  expect(fits("Home, class booking, gallery", "pages")).toBe(true);
  expect(fits("Class bookings and gallery showcase", "goal")).toBe(true);
  expect(fits("Home, gallery, about", "pages")).toBe(false);
  expect(fits("Attract local visitors", "goal")).toBe(false);
  expect(fits("Home, class booking, gallery, shop", "pages")).toBe(false);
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

it("names the open points that change the price first, and follows edits", () => {
  const initial = start(sample);
  expect(beforeQuote(initial)).toEqual([
    "Number of pages",
    "Who provides text, logo and photos",
    "Deadline",
  ]);
  const goal = bakery.find((i) => i.id === "goal")!;
  const settled = change(initial, goal, "decision", goal.topic, "A menu", "")!;
  expect(beforeQuote(remove(settled, "deadline"))).toEqual([
    "Number of pages",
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
    expect(q.text).toBe("What should this website do for you first?");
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

function ask(claim: string, question: string, choices: string[], key = "goal") {
  const open = sample.items.find((i) => i.id === "goal")!;
  const fact = { ...sample.items.find((i) => i.claim)!, id: "said", claim };
  return rankedQuestions(
    [fact, open],
    new Map([["goal", key]]),
    "website",
    new Map([["goal", { question, choices }]]),
  )[0].text;
}
it.each([
  ["Customers can book a repair online", "Should online booking come first?"],
  ["Parents pay fees on the site", "Besides fee payment, what matters most?"],
  ["A contact form", "Is this for new or existing customers?"],
])(
  "keeps a question about work the client asked for: %s",
  (claim, question) => {
    expect(ask(claim, question, ["New customers", "Existing customers"])).toBe(
      question,
    );
  },
);
it("keeps a choice that adds to agreed work, and drops one that assumes it", () => {
  const q = "What should the site do first?";
  expect(ask("Online booking", q, ["Booking", "Booking plus a gallery"])).toBe(
    q,
  );
  expect(ask("Online booking", q, ["Booking", "Blog plus booking"])).not.toBe(
    q,
  );
});
it("never asks whether the site should work on phones", () => {
  const q = "Which screens matter?";
  expect(ask("A menu", q, ["Mobile responsive", "Desktop only"])).not.toBe(q);
});
it("asks about someone else's idea before style", () => {
  const base = sample.items.find((i) => i.id === "goal")!;
  const text = "My brother thinks we should add a chat bot";
  const idea = {
    ...base,
    id: "idea",
    topic: "Chat bot",
    label: "unclear" as const,
    quotes: [{ text, spanId: "S1", start: 0, end: text.length }],
  };
  const keys = ["goal", "features", "size", "style", "pages", "deadline"];
  const order = rankedQuestions(
    [...keys.map((id) => ({ ...base, id })), idea],
    new Map(keys.map((id) => [id, id])),
    "website",
  );
  expect(order[1].text).toContain(text);
  expect(order[1].options.map((o) => o.text)).toContain("Leave it out");
});
it("asks about an idea once", () => {
  const goal = sample.items.find((i) => i.id === "goal")!;
  const text = "Mera dost bol raha hai app bhi bana lo";
  const idea = {
    ...goal,
    id: "idea",
    topic: "Mobile app",
    label: "unclear" as const,
    quotes: [{ text, spanId: "S1", start: 0, end: text.length }],
  };
  const list = rankedQuestions(
    [goal, idea],
    new Map([["goal", "goal"]]),
    "website",
    new Map([
      [
        "goal",
        {
          question: "Should the mobile app be included?",
          choices: ["No app, website only", "Yes, include it"],
        },
      ],
    ]),
  );
  expect(list.filter((q) => /\bapp\b/.test(q.text))).toHaveLength(1);
});
it.each([
  ["Who will provide the photos?", ["Client provides them", "Freelancer does"]],
  ["When does the term start?", ["Before August", "Before September"]],
])("does not send the client a question like: %s", (question, choices) => {
  expect(ask("A menu", question, choices)).not.toBe(question);
});
it.each([
  ["Do you need online ordering?", ["Yes, with delivery", "No, just the menu"]],
  ["Should the site include a blog?", ["Yes, add a blog", "No blog needed"]],
  ["What is the main goal?", ["Show the menu", "Take online orders"]],
  ["Do you have existing colours or a logo?", ["Yes, I do", "No, start fresh"]],
  [
    "Which features do you need?",
    ["Contact form and links", "Contact form and blog"],
  ],
  ["What beyond a contact form do you need?", ["Online ordering", "A map"]],
])("keeps a question that only asks: %s", (question, choices) => {
  expect(ask("A website for a bakery", question, choices)).toBe(question);
});
it("does not ask about details of work nobody agreed to", () => {
  const q = "Should the blog have comments?";
  expect(ask("A website", q, ["Yes", "No, keep it simple"])).not.toBe(q);
});
it("offers 'only what I asked for' only after the client asked for something", () => {
  const open = { ...sample.items.find((i) => i.id === "goal")!, id: "f" };
  const fact = {
    ...sample.items.find((i) => i.claim)!,
    id: "x",
    claim: "A map",
  };
  const choices = (section: "project" | "features") =>
    rankedQuestions(
      [{ ...fact, section, topic: "Said" }, open],
      new Map([["f", "features"]]),
      "website",
    )[0].options[0].text;
  expect(choices("project")).toBe("Read about us and contact us");
  expect(choices("features")).toBe("Only what I already asked for");
});
