import { mask } from "../lib/input";
import { it, expect, vi, afterEach } from "vitest";
import { check } from "../lib/server/check";
import { speakers, split } from "../lib/split";
import { fallback } from "../lib/server/fallback";
import { review } from "../lib/server/review";
import { copy } from "../lib/output";
import { sample } from "../lib/sample";
import { start, approve, items, match } from "../lib/state";

const empty = {
  client: "",
  website: false,
  relevant: [],
  facts: [],
  unclear: [],
  vague: [],
};
const fact = (quote: string, claim = quote) => ({
  spanId: "S1",
  section: "project" as const,
  topic: "Work",
  decision: "deliverable",
  quote,
  claim,
});
const read = (text: string, facts = [fact(text)]) =>
  check(text, split(text).spans, { ...empty, facts });
it("keeps reported ideas open even when only the feature is quoted", () => {
  const text = "My sister thinks we should add a blog.";
  expect(read(text, [fact("add a blog", "Add a blog")]).items[0]).toMatchObject(
    { label: "unclear", quotes: [{ text }] },
  );
  expect(
    read("My sister will approve the logo.", [
      fact(
        "My sister will approve the logo",
        "The sister will approve the logo",
      ),
    ]).items[0].label,
  ).toBe("confirmed");
});
it("recovers the words behind missing decisions without borrowing builder lines", () => {
  const text = "Client: It should look modern.\nMe: ASAP!";
  const review = check(text, split(text).spans, {
    ...empty,
    vague: [{ ...fact("It should look modern."), decision: "style" }],
  });
  expect(review.items.find((i) => i.id === "style")).toMatchObject({
    label: "unclear",
    quotes: [{ text: "modern" }],
  });
  expect(review.vague.map((v) => v.quote.text)).toEqual(["modern"]);
  expect(review.items.find((i) => i.id === "deadline")?.label).toBe("missing");
});
it.each([
  "a logo and a two sided flyer",
  "a poster and a double-sided brochure",
])("recognises a closed list of pieces in %s", (pair) => {
  const text = "Please design " + pair + ".";
  for (const review of [read(text, [fact(pair)]), fallback(text)])
    expect(review.items.some((i) => i.id === "size")).toBe(false);
});
it("does not take print sides or an incomplete list as a piece count", () => {
  for (const text of [
    "Design two sided flyers",
    "Design a logo and some flyers",
    "Design a logo and a flyer and more posters",
  ])
    expect(read(text).items.find((i) => i.id === "size")?.label).toBe(
      "missing",
    );
});
it("keeps a reply code and question in the copied checklist", () => {
  const s = start(sample),
    { question, reply } = match("1A", s.questions)[0];
  const text = copy(
    approve(s, items(s)[4], question!, reply!),
    "Checklist",
    "Email",
  );
  expect(text).toContain("Reply: “1A”");
  expect(text).toContain(question!.text);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("switches models after a silent attempt within the same stage", async () => {
  vi.stubEnv("GEMINI_API_KEY", "fake");
  vi.stubEnv("ADAPTION_API_KEY", "");
  const silent = new AbortController();
  vi.spyOn(AbortSignal, "timeout")
    .mockImplementationOnce(() => new AbortController().signal)
    .mockImplementationOnce(() => silent.signal);
  const response = (v: unknown) =>
    Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(v) }] } }],
    });
  const fetch = vi
    .fn()
    .mockImplementationOnce((_, { signal }) => {
      silent.abort();
      signal.throwIfAborted();
    })
    .mockResolvedValueOnce(
      response({ ...empty, facts: [fact("Design a logo")] }),
    )
    .mockResolvedValueOnce(
      response({ checks: [], questions: [], readings: [] }),
    );
  vi.stubGlobal("fetch", fetch);
  expect((await review("Design a logo")).source).toBe("model");
  expect(fetch.mock.calls[0][0]).not.toBe(fetch.mock.calls[1][0]);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("copies the exact evidence but withholds an unapproved interpretation", () => {
  for (const tab of ["Brief", "Checklist"]) {
    const text = copy(start(sample), tab, "WhatsApp");
    expect(text).toContain(
      "Mobile support: To be confirmed (not approved yet)",
    );
    expect(text).toContain("“work on phones”");
    expect(text).not.toContain("Works on phones");
  }
});

it("rejects cross-site posts before asking a model", async () => {
  const { POST } = await import("../app/api/review/route");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const req = new Request("http://localhost/api/review", {
    method: "POST",
    headers: { "sec-fetch-site": "cross-site" },
    body: JSON.stringify({ text: "A logo" }),
  });
  expect((await POST(req)).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});
it("keeps long messages usable while preserving exact vague words", async () => {
  const { mask } = await import("../lib/input");
  const text = "modern ".repeat(2100) + "t".repeat(5200);
  expect(mask(text)).toBe(text);
  expect(fallback(text).vague.map((v) => v.quote.text)).toEqual(["modern"]);
});
it("leaves generated prices and delivery estimates out of options and readings", async () => {
  vi.stubEnv("GEMINI_API_KEY", "fake");
  vi.stubEnv("ADAPTION_API_KEY", "");
  const response = (v: unknown) =>
    Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(v) }] } }],
    });
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        response({ ...empty, facts: [fact("Design a logo")] }),
      )
      .mockResolvedValueOnce(
        response({
          checks: [],
          readings: [
            { id: "deadline", floor: "Within 2 days", ceiling: "One week" },
          ],
          questions: [
            {
              id: "deadline",
              question: "When should we start?",
              choices: ["After ten thousand rupees", "After a deposit"],
            },
          ],
        }),
      ),
  );
  const result = await review("Design a logo");
  expect(result.source).toBe("model");
  expect(result.items.find((i) => i.id === "deadline")?.readings).toBeNull();
  expect(result.questions.find((q) => q.itemId === "deadline")?.text).toBe(
    "When do you need the work?",
  );
});

it("asks whether a reported idea belongs in scope without assuming it does", async () => {
  const { questions } = await import("../lib/server/rank");
  const text = "My sister thinks we should add a blog.";
  const keys = new Map<string, string>();
  const result = check(
    text,
    split(text).spans,
    {
      ...empty,
      website: true,
      unclear: [{ ...fact("a blog"), decision: "features" }],
    },
    undefined,
    keys,
  );
  const q = questions(
    result.items,
    keys,
    "website",
    new Map([
      [
        "features",
        { question: "What goes on the blog?", choices: ["News", "Events"] },
      ],
    ]),
  ).find((q) => q.itemId === "features")!;
  expect(q.text).toContain("Should we include this suggestion?");
  expect(q.text).toContain(text);
  expect(q.options.map((o) => o.text)).toEqual([
    "Include it",
    "Leave it out",
    "Something else / not sure",
  ]);
});

it.each([
  ["Our school wants a website", "The client's school wants a website"],
  ["The client wants a logo", "The client wants a logo"],
  ["My husband wants a website for his shop", "A website for a shop"],
  ["Our NGO wants 3 posters", "The client wants 3 posters"],
  ["My boss says we need a logo", "The client needs a logo"],
  ["My friend recommended you, I need a logo", "The client needs a logo"],
])("keeps an ordinary request confirmed: %s", (text, claim) => {
  expect(read(text, [fact(text, claim)]).items[0].label).toBe("confirmed");
});
it.each([
  "My sister thinks we should add a blog",
  "My partner suggested a chat box",
  "Our designer recommended adding a video",
  "He said we should make an app",
])("keeps another person's idea open: %s", (text) => {
  expect(read(text).items[0].label).toBe("unclear");
});
it.each([
  [
    "Need an app like Uber for my town",
    "The client needs an app like Uber",
    false,
  ],
  [
    "We need an online store for spices",
    "The client wants an online store",
    false,
  ],
  [
    "Write articles for our app",
    "The client wants articles about the app",
    true,
  ],
  [
    "Need a poster for the app launch",
    "The client wants a poster for an app launch",
    true,
  ],
])("asks how many pieces only when it makes sense: %s", (text, claim, asks) => {
  expect(
    read(text, [fact(text, claim)]).items.some((i) => i.id === "size"),
  ).toBe(asks);
});
it("keeps two unsaved contacts apart after masking", () => {
  const text =
    "[12/12/26, 10:10 AM] +91 98765 43210: Need a logo, call 98765 43210\n[12/12/26, 10:11 AM] +91 91234 56789: Sure\n[12/12/26, 10:12 AM] +91 98765 43210: By Friday";
  const hidden = mask(text);
  expect(hidden).not.toMatch(/\d{5}/);
  expect(speakers(hidden)).toEqual(["Phone 1", "Phone 2"]);
  expect(mask(hidden)).toBe(hidden);
  expect(mask("9876543210 is my number: call me")).toBe(
    "[phone] is my number: call me",
  );
});
