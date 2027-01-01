import { template } from "../lib/server/rank";
import { afterEach, expect, it, vi } from "vitest";
import { privacyLine } from "../lib/server/model";
import { Review } from "../lib/contract";
import { copy, formats } from "../lib/output";
import {
  approve,
  assign,
  change,
  copied,
  draftReply,
  items,
  match,
  restore,
  selectedRound,
  start,
} from "../lib/state";

afterEach(() => vi.unstubAllEnvs());
it.each([
  ["", "", "", /^No AI service/, /Gemini|Adaption/],
  ["g", "", "", /^Google’s Gemini reads/, /Adaption/],
  ["", "a", "", /^Adaption’s AI reads/, /Gemini/],
  ["", "a", "adaption", /^Adaption’s AI reads/, /Gemini/],
  ["g", "a", "", /^Google’s Gemini reads.*or Adaption’s AI if/, /SECRET/],
  [
    "g",
    "a",
    "adaption",
    /^Adaption’s AI reads.*or Google’s Gemini if/,
    /SECRET/,
  ],
])("names only the services set up (%s %s %s)", (g, a, first, yes, no) => {
  vi.stubEnv("GEMINI_API_KEY", g && "SECRET");
  vi.stubEnv("ADAPTION_API_KEY", a && "SECRET");
  vi.stubEnv("AI_FIRST", first);
  expect(privacyLine()).toMatch(yes);
  expect(privacyLine()).not.toMatch(no);
  expect(privacyLine()).not.toContain("SECRET");
});

function open(text: string, id: string, question: string, choices: string[]) {
  return start(
    Review.parse({
      version: 1,
      source: "model",
      text,
      spans: [{ id: "S1", start: 0, end: text.length, speaker: "client" }],
      items: [
        {
          id,
          section: "constraints",
          topic: id,
          claim: null,
          label: "unclear",
          quotes: [{ spanId: "S1", start: 0, end: text.length, text }],
          support: "unchecked",
          readings: null,
        },
      ],
      vague: [],
      questions: [
        {
          id: "q1",
          itemId: id,
          text: question,
          why: "",
          options: [...choices, "Something else / not sure"].map((text, n) => ({
            id: "ABCD"[n],
            text,
          })),
        },
      ],
    }),
  );
}
const date = () =>
  open("Can it be ready by the 16th?", "deadline", "Which month is it?", [
    "This month",
    "Next month",
  ]);
it("asks about the client's own number, even inside a question", () => {
  const item = {
    ...date().review.items[0],
    quotes: [
      { text: "Can you build it for 60k?", spanId: "S1", start: 0, end: 25 },
    ],
  };
  const row = template(item, new Map([[item.id, "budget"]]), "website");
  expect(row.text).toContain("Can you build it for 60k?");
  expect(row.text).toContain("Is that the most you want to spend?");
});
function answer(s: ReturnType<typeof date>, text: string) {
  const question = s.questions[0];
  const reply = match(text, [question])[0].reply ?? assign(text, question)!;
  return approve(s, items(s)[0], question, reply);
}
it.each([
  [date(), "1A", "Can it be ready by the 16th?", "This month"],
  [
    open("60k?", "budget", "Is that the most you want to spend?", [
      "Yes, that is the limit",
      "It can go up a little",
    ]),
    "1A",
    "60k?",
    "Yes, that is the limit",
  ],
  [
    open("Maybe 3 or 4 posts", "size", "How many?", ["Three", "Four"]),
    "Four please",
    "Maybe 3 or 4 posts",
    "Four please",
  ],
])(
  "keeps the client's first words beside the answer",
  (s, text, quote, value) => {
    const next = answer(s, text);
    expect(restore(JSON.stringify(next))).toEqual(next);
    for (const tab of ["Brief", "Checklist"])
      for (const format of formats)
        expect(copy(next, tab, format)).toContain(
          `Client wrote: “${quote}” · Client answered: “${value}”`,
        );
    // A corrected answer keeps them too.
    expect(copy(answer(next, "1B"), "Brief", "Email")).toContain(quote);
  },
);
it("still opens answers saved before quotes were kept", () => {
  const next = answer(date(), "1A");
  const old = { ...next, edits: [{ ...next.edits[0], quotes: [] }] };
  expect(restore(JSON.stringify(old))).toEqual(old);
});
it("does not let the old quote prove new wording", () => {
  const next = answer(date(), "1A");
  const edit = (quote: string) =>
    change(next, items(next)[0], "confirmed", "Deadline", "16 May", quote);
  expect(edit("")).toBeUndefined();
  expect(items(edit("by the 16th")!)[0].approved).toBe(false);
});

it("starts on the newest round only when the old reply was written over", () => {
  const first = draftReply(copied(date(), "2027-01-01"), "1A, 2 by Friday");
  const changed = {
    ...first,
    questions: [{ ...first.questions[0], text: "Which month?" }],
  };
  const second = copied(changed, "2027-01-02");
  expect(selectedRound(second)).toBe(1);
  expect(selectedRound(draftReply(second, "1B", true))).toBe(2);
  expect(selectedRound(draftReply(second, "1A, 2 by Friday, 3B", true))).toBe(
    1,
  );
  expect(selectedRound(draftReply(second, "1A, 2 by Frida"))).toBe(1);
  expect(selectedRound(draftReply(draftReply(second, "1B", true), ""))).toBe(2);
});
