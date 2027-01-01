import { expect, it } from "vitest";
import { Review } from "../lib/contract";
import { split } from "../lib/split";
import { check } from "../lib/server/check";
import { fallback } from "../lib/server/fallback";
import { questions } from "../lib/server/rank";

function extract(text: string, decision: string, claims: string[]) {
  const keys = new Map<string, string>();
  const spans = split(text).spans;
  const review = check(
    text,
    spans,
    {
      client: "",
      website: false,
      relevant: [],
      unclear: [],
      vague: [],
      facts: claims.map((claim, n) => ({
        topic: decision,
        decision,
        section: "project",
        claim,
        spanId: spans[n].id,
        quote: text.slice(spans[n].start, spans[n].end),
      })),
    },
    undefined,
    keys,
  );
  review.questions = questions(review.items, keys, "general");
  return Review.parse(review);
}
it.each([
  ["budget", "Budget is Rs 12000.", "Budget is Rs 18000."],
  ["deadline", "Deadline: Monday.", "Deadline: Wednesday."],
  ["pages", "Pages: 5.", "Pages: 3."],
  ["budget", "बजट १० हजार।", "बजट २० हजार।"],
])("compares competing %s even with one missing extraction", (key, a, b) => {
  const text = a + "\n" + b;
  for (const review of [
    extract(text, key, [a]),
    extract(text, key, [a, b]),
    fallback(text),
  ]) {
    expect(review.items.find((i) => i.id === key)).toMatchObject({
      label: "unclear",
      claim: null,
      quotes: [{ text: a }, { text: b }],
    });
    expect(review.items.some((i) => i.label === "confirmed")).toBe(false);
    expect(review.questions[0].options.map((o) => o.text)).toEqual([
      a,
      b,
      "Something else / not sure",
    ]);
  }
});
it("keeps separate milestones, equal amounts and explicit corrections distinct", () => {
  const multiple = "Teaser by Tuesday. Film by Friday.";
  expect(
    extract(
      multiple,
      "deadline",
      multiple.split(". ").map((x) => x.replace(".", "")),
    ).items.filter((i) => i.claim),
  ).toHaveLength(2);
  for (const line of [
    "Budget 10k. Budget 10000.",
    "Budget 10k. Actually make it 20k.",
    "Budget for video 10k. Budget for design 20k.",
  ])
    expect(
      fallback(line).items.some((i) => i.topic.startsWith("Conflicting")),
    ).toBe(false);
});
it("keeps a conditional extra open even if a generated claim repeats the condition", () => {
  const text = "If the launch goes well, add an app.";
  expect(extract(text, "features", [text]).items[0].label).toBe("unclear");
});

it("keeps title and company lines above forwarded work out of evidence", () => {
  const text =
    "We need a website.\r\nRegards,\r\nSam Roy\r\nCreative Director\r\nPremium Videos\r\n----- Forwarded message -----\r\nPlease make a poster.";
  expect(split(text).spans.map((s) => text.slice(s.start, s.end))).toEqual([
    "We need a website.",
  ]);
});
it.each([
  ["We run a delivery app.", "The client needs a delivery app."],
  ["Please make a logo.", "No logo"],
  ["Could you do this for 1.5 lakh?", "The budget is 1.5 lakh."],
])(
  "does not convert background, positive requests or negotiations into settled work in %s",
  (text, claim) => {
    expect(extract(text, "deliverable", [claim]).items[0].label).toBe(
      "unclear",
    );
  },
);

it.each([
  ["Budget 15 to 20k.", "Budget 20k", "unclear"],
  ["Budget 15 to 20k.", "Budget 15 to 20k", "confirmed"],
  ["Budget 20k.", "Budget 20", "unclear"],
  ["Budget dedh lakh.", "Budget 150000", "confirmed"],
  ["Budget dhai hazaar.", "Budget 2500", "confirmed"],
  ["बजट पंद्रह हजार रुपये है।", "Budget 15000 rupees", "confirmed"],
])("retains amount and range in %s → %s", (text, claim, label) => {
  expect(extract(text, "budget", [claim]).items[0].label).toBe(label);
});
