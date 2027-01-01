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
