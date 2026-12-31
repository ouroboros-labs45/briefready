import { it, expect, vi, afterEach } from "vitest";
import { sample } from "../lib/sample";
import { Review } from "../lib/contract";
import {
  start,
  items,
  approveAll,
  weak,
  approve,
  copied,
  questions,
  match,
  restore,
  change,
  addSentence,
  sentQuestions,
} from "../lib/state";
import { formats, copy, groups } from "../lib/output";
import { getReview } from "../lib/engine";
import { examples } from "../lib/examples";
const s = start(sample);
it("requires individual approval for weak and unchecked claims", () => {
  for (const support of ["weak", "unchecked"] as const) {
    const next = start({
      ...sample,
      items: sample.items.map((i, n) => (n === 0 ? { ...i, support } : i)),
    });
    expect(weak(next, items(next)[0])).toBe(true);
    expect(items(approveAll(next))[0].approved).toBe(false);
  }
  for (const format of formats)
    expect(copy(s, "Brief", format)).toContain("(not approved yet)");
});
it("does not trust a changed quote on a restored claim", () => {
  const item = items(approveAll(s))[0];
  const next = restore(
    JSON.stringify({
      ...s,
      edits: [{ ...item, quotes: sample.items[1].quotes }],
    }),
  )!;
  expect(items(next)[0].approved).toBe(false);
  expect(items(approveAll(next))[0].approved).toBe(false);
});
it("provides three validated examples and excludes the builder", () => {
  expect(examples).toHaveLength(3);
  for (const { review } of examples)
    expect(Review.parse(review).source).toBe("sample");
  expect(examples[2].review.spans.some((p) => p.speaker === "builder")).toBe(
    true,
  );
  expect(
    examples[1].review.items.some((i) =>
      i.readings?.ceiling.includes("editable"),
    ),
  ).toBe(true);
});
it("adds only an exact client sentence, with explicit approval", () => {
  const review = {
    ...sample,
    spans: sample.spans.map((p, n) =>
      n === 1 ? { ...p, speaker: "builder" as const } : p,
    ),
  };
  const next = addSentence(start(review), "S1", "new")!;
  expect(items(next).at(-1)).toMatchObject({
    value: sample.text.split("\n")[0],
    manual: true,
    approved: true,
  });
  expect(addSentence(start(review), "S2", "other")).toBeUndefined();
  expect(copy(next, "Brief", "Email")).toContain("Added by you");
});
it("keeps dates and exclusions outside delivery and routes clear responsibility", () => {
  let next = s;
  for (const [n, value] of [
    [3, "Friday"],
    [6, "No checkout"],
    [5, "The client supplies photos"],
  ] as const) {
    const item = items(s)[n];
    next = change(next, item, "decision", item.topic, value, "")!;
  }
  const list = groups(next, true);
  expect(
    list.find((g) => g.title === "We deliver")?.items.map((i) => i.value),
  ).not.toContain("No checkout");
  expect(list.find((g) => g.title === "Not included")?.items[0].value).toBe(
    "No checkout",
  );
  expect(
    list
      .find((g) => g.title === "Limits and dates")
      ?.items.some((i) => i.value === "Friday"),
  ).toBe(true);
  expect(list.find((g) => g.title === "Client provides")?.items[0].value).toBe(
    "The client supplies photos",
  );
  for (const f of formats)
    expect(copy(next, "Checklist", f)).not.toContain("—");
});
it("retains numbered rounds, frozen choices and corrections", () => {
  const first = copied(s, "2027-01-01");
  expect(copied(first, "2027-01-02").rounds).toHaveLength(1);
  const { question, reply } = match("1A", first.snapshot!)[0];
  const answered = approve(first, items(first)[4], question!, reply!, 1);
  expect(questions(answered).map((q) => q.id)).toEqual(["q2", "q3"]);
  const second = copied(answered, "2027-01-02");
  expect(second.rounds).toHaveLength(2);
  const corrected = approve(
    second,
    items(second)[4],
    question!,
    match("1B", first.snapshot!)[0].reply!,
    1,
  );
  expect(corrected.history?.map((h) => h.reply.replyQuote)).toEqual([
    "1A",
    "1B",
  ]);
  expect(restore(JSON.stringify(corrected))).toEqual(corrected);
  expect(copy(corrected, "Brief", "Email")).not.toContain("1A");
  expect(copy(corrected, "Brief", "Email")).toContain("1B");
  expect(
    restore(
      JSON.stringify({
        ...corrected,
        history: [{ ...corrected.history![0], round: 99 }],
      }),
    ),
  ).toBeUndefined();
});
it("keeps the order of an unexported reply while approving several answers", () => {
  const draft = { ...s, replyDraft: "1A, 2B, 3A" };
  const { question, reply } = match(draft.replyDraft, sentQuestions(draft))[0];
  const next = approve(draft, items(draft)[4], question!, reply!);
  expect(match(next.replyDraft!, sentQuestions(next))[1].question?.id).toBe(
    "q2",
  );
  expect(match(next.replyDraft!, sentQuestions(next))[2].question?.id).toBe(
    "q3",
  );
  expect(sentQuestions(restore(JSON.stringify(next))!)).toEqual(s.questions);
});
it("does not settle not sure", () =>
  expect(match("1. not sure", s.questions)[0].reply).toBeUndefined());
afterEach(() => vi.unstubAllGlobals());
it("sends the selected client", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () =>
    Response.json({ ...sample, source: "model" }),
  );
  vi.stubGlobal("fetch", fetch);
  await getReview(sample.text, "Mira");
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
    client: "Mira",
  });
});
it("does not claim a fallback prompt was never mentioned", () => {
  const next = start({ ...sample, source: "fallback" });
  expect(copy(next, "Brief", "Email")).not.toContain("not mentioned");
  expect(copy(next, "Checklist", "Email")).toContain("Check manually");
});

it("files a spending limit under limits, not exclusions", () => {
  const next = change(
    s,
    items(s)[3],
    "decision",
    "Budget",
    "No more than 15,000",
    "",
  )!;
  const title = groups(next, true).find((g) =>
    g.items.some((i) => i.value === "No more than 15,000"),
  )?.title;
  expect(title).not.toBe("Not included");
});
