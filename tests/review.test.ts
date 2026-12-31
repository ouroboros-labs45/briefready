import { it, expect, vi, afterEach } from "vitest";
import { sample } from "../lib/sample";
import {
  start,
  change,
  items,
  approveAll,
  approve,
  save,
  match,
  assign,
  restore,
  remove,
  questions,
  editQuestion,
} from "../lib/state";
import { copy, formats } from "../lib/output";
import { getReview } from "../lib/engine";
const s = start(sample);
it("1. checks changed wording independently even with a new quote", () => {
  for (const quote of ["", "website"]) {
    const next = change(
      s,
      items(approveAll(s))[1],
      "confirmed",
      "Works on phones",
      "Works on phones and native iOS app",
      quote,
    )!;
    const item = items(approveAll(next))[1];
    expect(item.approved).toBe(false);
    expect(
      copy(save(next, { ...item, approved: true }), "Brief", "Email"),
    ).toContain("(your wording)");
  }
});
it("2. keeps a validated copy after edits, removals and deleted items", () => {
  const sent = { ...s, snapshot: questions(s) };
  const next = remove(
    editQuestion(
      { ...sent, questions: s.questions.slice(1) },
      { ...s.questions[1], text: "Edited" },
    ),
    "goal",
  );
  const loaded = restore(JSON.stringify(next));
  expect(loaded?.snapshot).toEqual(s.questions);
  expect(match("2B", loaded!.snapshot!)[0].question?.text).toBe(
    s.questions[1].text,
  );
  expect(
    restore(
      JSON.stringify({ ...s, snapshot: [s.questions[0], s.questions[0]] }),
    ),
  ).toBeUndefined();
  expect(restore(JSON.stringify(s))).toEqual(s);
});
it("3. blocks numbered options from manual assignment", () => {
  for (const raw of [
    "2E",
    "9Z",
    "2C",
    "9A",
    "1A maybe",
    "Q1: A",
    "1. option B",
    "1-A",
  ])
    expect(assign(raw, s.questions[0])).toBeUndefined();
  for (const raw of ["2 weeks", "10 days", "3 pages"])
    expect(assign(raw, s.questions[0])?.answer).toBe(raw);
});
it.each(formats)("4. preserves sources and open labels in %s", (format) => {
  for (const tab of ["Brief", "Checklist"]) {
    const text = copy(approveAll(s), tab, format);
    expect(text).toContain(
      'Deadline — To be confirmed (client said "quickly")',
    );
    expect(text).toContain("To be confirmed (not mentioned)");
    expect(text).toContain("Unclear");
    expect(text).toContain("Missing");
  }
  expect(copy(approveAll(s), "Checklist", format)).toContain("[S2]");
  const { question, reply } = match("2B", s.questions)[0];
  expect(
    copy(approve(s, items(s)[3], question!, reply!), "Checklist", format),
  ).toContain("client’s reply");
});
const replies: [string, string][] = [
  ["1A", "A"],
  ["1. A", "A"],
  ["1) a", "A"],
  ["1 - A", "A"],
  ["1-A", "A"],
  ["1:A", "A"],
  ["1. option B", "B"],
  ["Q1 A", "A"],
  ["Q1: A", "A"],
  ["q2 b", "B"],
  ["Q2. Option B", "B"],
  ["1A and 2B", "A|B"],
  ["1A aur 2B", "A|B"],
  ["1A & 2B", "A|B"],
  ["1A&2B", "A|B"],
  ["1A,2B,3A", "A|B|A"],
  ["1A 2B", "A|B"],
  ["1. A 2. in 10 days", "A|in 10 days"],
  ["1. C - only 1 b", "only 1 b"],
  ["1. C - only 1 b, cakes", "only 1 b, cakes"],
  ["1. C - only 1 b; 2B", "only 1 b|B"],
  ["1C - cakes, 2B", "cakes|B"],
  ["1C - cakes, bread and tea", "cakes, bread and tea"],
  ["1C - cakes; Q2 A", "cakes|A"],
  ["2. Diwali se 10 din pehle", "Diwali se 10 din pehle"],
  ["1C - sirf mithai aur chai", "sirf mithai aur chai"],
  ["2. kal tak, 3A", "kal tak|A"],
  ["1C - only 1 b\n2B", "only 1 b|B"],
  ["2. by Friday, 10am, 3A", "by Friday, 10am|A"],
  ["1C", "?"],
  ["1A maybe", "?"],
  ["2C", "?"],
  ["9A", "?"],
  ["1. option D", "?"],
  ["1. A or B", "?"],
  ["2 weeks", "?"],
  ["Q1: B; Q2: A", "B|A"],
  ["1C - cakes and 2B", "cakes and 2B"],
  ["1. C - सिर्फ केक", "सिर्फ केक"],
];
it.each(replies)("5. parses %s", (raw, expected) => {
  expect(
    match(raw, s.questions)
      .map((m) => m.reply?.optionId ?? m.reply?.answer ?? "?")
      .join("|"),
  ).toBe(expected);
});
afterEach(() => vi.unstubAllGlobals());
it.each([
  [413, "too long"],
  [429, "busy"],
  [503, "busy"],
  [501, "couldn’t review"],
] as const)("distinguishes status %i", async (status, message) => {
  vi.stubGlobal("fetch", async () =>
    Response.json({ error: "error" }, { status }),
  );
  await expect(getReview("hello")).rejects.toThrow(message);
});
it("distinguishes network errors", async () => {
  vi.stubGlobal("fetch", async () => {
    throw new TypeError();
  });
  await expect(getReview("hello")).rejects.toThrow("connection");
});

it("keeps an ambiguous numbered answer open while preserving a real quantity", () => {
  expect(assign("2E", s.questions[0])).toBeUndefined();
  expect(assign("9Z", s.questions[0])).toBeUndefined();
  expect(assign("2 days", s.questions[0])?.answer).toBe("2 days");
});
