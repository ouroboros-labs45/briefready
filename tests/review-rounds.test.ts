import { it, expect, vi, afterEach } from "vitest";
import { sample } from "../lib/sample";
import { Review } from "../lib/contract";
import {
  start,
  assign,
  draftReply,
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

it.each([true, false])(
  "moves fully approved drafts to the new list after copy, prior copy %s",
  (prior) => {
    const draft = draftReply(prior ? copied(s) : s, "1A");
    const { question, reply } = match("1A", sentQuestions(draft))[0];
    const approved = approve(draft, items(draft)[4], question!, reply!);
    const next = copied(restore(JSON.stringify(approved))!);
    const reloaded = restore(JSON.stringify(next))!;
    expect(reloaded.replyDraft ?? "").toBe("");
    expect(match("1B", sentQuestions(reloaded))[0].question?.id).toBe("q2");
    expect(reloaded.history?.[0].reply.replyQuote).toBe("1A");
  },
);

it.each(["1A, 2B", "1A, thanks"])(
  "preserves unfinished text and its original questions for %s",
  (text) => {
    const draft = draftReply(copied(s), text);
    const { question, reply } = match(text, sentQuestions(draft))[0];
    const next = copied(approve(draft, items(draft)[4], question!, reply!));
    const reloaded = restore(JSON.stringify(next))!;
    expect(reloaded.replyDraft).toBe(text);
    expect(sentQuestions(reloaded)).toEqual(s.questions);
  },
);

it("matches numbered deadlines, keeps evidence and preserves old manual answers", () => {
  const list = [s.questions[0], s.questions[2], s.questions[1]];
  const { question, reply } = match("1A, 2B, 3 by Friday", list)[2];
  expect(reply).toMatchObject({
    answer: "by Friday",
    replyQuote: "3 by Friday",
  });
  const next = approve(
    s,
    items(s).find((i) => i.id === question!.itemId)!,
    question!,
    reply!,
  );
  expect(restore(JSON.stringify(next))).toEqual(next);
  expect(assign("3 by Friday", list[2], 3)?.answer).toBe("by Friday");
  expect(assign("3 by Friday", list[1], 2)?.answer).toBe("3 by Friday");
  const old = approve(
    s,
    items(s).find((i) => i.id === question!.itemId)!,
    question!,
    {
      ...reply!,
      answer: "3 by Friday",
    },
  );
  expect(restore(JSON.stringify(old))).toEqual(old);
});

it.each([
  "3 pages",
  "2 weeks is fine",
  "5000",
  "3 photos I will send",
  "10 March",
])("leaves %s for manual assignment", (raw) => {
  const list = Array.from({ length: 10 }, (_, n) => ({
    ...s.questions[0],
    id: "q" + (n + 1),
  }));
  expect(match(raw, list)[0].reply).toBeUndefined();
  const number = parseInt(raw, 10);
  expect(assign(raw, list[number - 1] ?? list[0], number)?.answer).toBe(raw);
});

it.each([
  ["Cancel the reel", "Not included"],
  ["The client cancelled the reel", "Not included"],
  ["The reel was dropped", "Not included"],
  ["reel cancel karo", "Not included"],
  ["free cancellation page", "We deliver"],
  ["Customers can cancel bookings online", "We deliver"],
  ["A list of cancelled orders", "We deliver"],
  ["Parcels are dropped at the gate", "We deliver"],
  ["The client wants to cancel the reel", "Not included"],
  ["drop-off point", "We deliver"],
])("files %s under %s", (value, title) => {
  const next = change(s, items(s)[0], "decision", "Deliverable", value, "")!;
  expect(
    groups(next, true).find((g) => g.items.some((i) => i.value === value))
      ?.title,
  ).toBe(title);
});

it("clears a fully approved manual answer after reload", () => {
  const draft = draftReply(copied(s), "Friday morning");
  const question = draft.questions[1];
  const approved = approve(
    draft,
    items(draft)[3],
    question,
    assign("Friday morning", question)!,
  );
  expect(copied(restore(JSON.stringify(approved))!).replyDraft).toBe("");
});

it("does not clear a later draft just because the same words were approved in another round", () => {
  const draft = draftReply(copied(s), "Friday morning");
  const question = draft.questions[1];
  const approved = approve(
    draft,
    items(draft)[3],
    question,
    assign("Friday morning", question)!,
  );
  const next = draftReply(copied(approved), "Friday morning");
  const changed = { ...next, questions: next.questions.slice(1) };
  expect(copied(changed).replyDraft).toBe("Friday morning");
});

it("keeps quantities intact and accepts explicit question numbers", () => {
  const quantity = {
    ...s.questions[1],
    itemId: "quantity",
    text: "How many pieces do you need?",
  };
  const list = [s.questions[0], quantity, s.questions[1]];
  expect(match("2 by Friday", list)[0].reply).toBeUndefined();
  expect(assign("2 by Friday", quantity, 2)?.answer).toBe("2 by Friday");
  for (const raw of [
    "Q2 by Friday",
    "2. by Friday",
    "Q3 by Friday",
    "3. by Friday",
  ])
    expect(match(raw, list)[0].reply?.answer).toBe("by Friday");
  expect(
    match("3 by Friday", [...list, s.questions[1]])[0].reply,
  ).toBeUndefined();
});

it.each(formats)(
  "records the shown %s questions once, even after editing",
  (format) => {
    const shown = questions(s);
    const text = copy(s, "Questions", format);
    const edited = {
      ...s,
      questions: s.questions.map((q) => ({ ...q, text: "Revised?" })),
    };
    const sent = copied(edited, undefined, shown);
    expect(copy(edited, "Questions", format)).not.toBe(text);
    expect(sentQuestions(sent)).toEqual(shown);
    expect(copied(sent, undefined, shown).rounds).toHaveLength(1);
    expect(copied(sent).rounds).toHaveLength(2);
  },
);
