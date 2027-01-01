import { expect, it } from "vitest";
import { split } from "../lib/split";
import { check } from "../lib/server/check";
import type { Reading } from "../lib/server/read";

const words = (text: string) =>
  split(text)
    .spans.filter((s) => s.speaker === "client")
    .map((s) => text.slice(s.start, s.end));
function label(text: string, claim: string, decision: string) {
  const { spans } = split(text);
  const fact = {
    spanId: spans[0].id,
    quote: text.slice(spans[0].start, spans[0].end),
    topic: "Point",
    decision,
    section: "project" as const,
    claim,
  };
  return check(text, spans, {
    client: "",
    website: false,
    relevant: [],
    facts: [fact],
    unclear: [],
    vague: [],
  }).items.find((i) => i.quotes.length)?.label;
}

it.each([
  ["Could you capture portraits of 6 chefs?", "6 portraits are wanted", "size"],
  [
    "For our book fair, could you design 4 standees?",
    "The client wants 4 standees",
    "size",
  ],
  ["Would you sketch a mascot for us?", "The client wants a mascot", ""],
])("keeps the request in %s", (text, claim, decision) => {
  expect(label(text, claim, decision)).toBe("confirmed");
});

it.each([
  ["Could you do this for 70k?", "The budget is 70k", "budget"],
  ["For this much work, could you accept 9k?", "The fee is 9k", "budget"],
  ["Can you manage 3 rounds?", "There are 3 rounds", "rounds"],
  ["Could you also capture a video?", "The client wants a video", ""],
])("leaves the question in %s open", (text, claim, decision) => {
  expect(label(text, claim, decision)).toBe("unclear");
});

it("keeps text between bracketed forward marks out of the client's words", () => {
  expect(
    words(
      "I run a tailoring shop and need a site.\n[Forwarded]\n90k lagega, app bhi banegi\n[end]\nNo app please.",
    ),
  ).toEqual(["I run a tailoring shop and need a site.", "No app please."]);
  expect(words("[Forwarded]\nNeed 5 banners.\n[end]")).toEqual([
    "Need 5 banners.",
  ]);
});

it("drops a signature with contact details but keeps a contact the client gives", () => {
  expect(
    words("Need a flyer.\n\nBest wishes,\nIra Sen\nira@example.com"),
  ).toEqual(["Need a flyer.", "ira@example.com"]);
  expect(words("Need a flyer with this address:\nira@example.com")).toContain(
    "ira@example.com",
  );
});

it("does not open many decisions from one shared sentence", () => {
  const text = "Need a one-page site for our choir.";
  const { spans } = split(text);
  const open = (decision: string) => ({
    spanId: "S1",
    quote: text,
    topic: decision,
    decision,
    section: "project" as const,
  });
  const run = (keys: string[]) =>
    check(text, spans, {
      client: "",
      website: true,
      relevant: [],
      facts: [],
      unclear: keys.map(open),
      vague: [],
    } satisfies Reading).items;
  const many = run(["goal", "deadline", "features", "hosting"]);
  expect(many.filter((i) => i.label === "unclear")).toEqual([]);
  expect(many.map((i) => i.id)).toEqual(
    expect.arrayContaining(["goal", "deadline", "features"]),
  );
  expect(run(["goal"]).find((i) => i.id === "goal")?.label).toBe("unclear");
});
