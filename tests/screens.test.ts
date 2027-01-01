import { it, expect, vi, afterEach } from "vitest";
import { sample } from "../lib/sample";
import { mask } from "../lib/input";
import {
  start,
  items,
  restore,
  change,
  match,
  approve,
  remove,
  questions,
  approveAll,
  unchecked,
  assign,
} from "../lib/state";
import { copy, formats } from "../lib/output";
import { getReview } from "../lib/engine";

const s = start(sample);
afterEach(() => vi.unstubAllGlobals());
it("masks contacts and preserves Hindi", () => {
  expect(mask("नमस्ते a+b@site.in, +91 98765 43210 or (212) 555-0199")).toBe(
    "नमस्ते [email], [phone] or [phone]",
  );
});
it("rejects invalid or sample API responses", async () => {
  for (const data of [
    sample,
    { ...sample, source: "model", text: "wrong" },
    { ...sample, source: "model", items: [] },
  ]) {
    vi.stubGlobal("fetch", async () => Response.json(data));
    await expect(getReview(sample.text)).rejects.toThrow();
  }
});
it("requires client words for promotion", () => {
  const style = items(s)[2];
  expect(change(s, style, "confirmed", "Style", "Modern", "")).toBeUndefined();
  expect(
    change(s, style, "confirmed", "Style", "Modern", "made up"),
  ).toBeUndefined();
  const updated = change(s, style, "confirmed", "Style", "Modern", "modern")!;
  expect(restore(JSON.stringify(updated))).toEqual(updated);
  expect(sample.items[2].claim).toBeNull();
});
it("ignores corrupt saved evidence", () => {
  expect(restore("{")).toBeUndefined();
  expect(
    restore(JSON.stringify({ ...s, edits: [{ ...items(s)[0], quotes: [] }] })),
  ).toBeUndefined();
});
it("matches explicit choices and numbered answers", () => {
  expect(
    match("1. A 2. in 10 days", s.questions).map((m) => m.reply?.optionId),
  ).toEqual(["A", null]);
  expect(
    match("1A, 2B, 3A", s.questions).map((m) => m.reply?.optionId),
  ).toEqual(["A", "B", "A"]);
  expect(match("1C, 9A, 1A maybe", s.questions).every((m) => !m.reply)).toBe(
    true,
  );
});
it("keeps approved reply evidence after question edits", () => {
  const { reply, question } = match("1A", s.questions)[0];
  const updated = approve(s, items(s)[4], question!, reply!);
  expect(restore(JSON.stringify(updated))).toEqual(updated);
  expect(copy({ ...updated, questions: [] }, "Brief", "Email")).toContain(
    "Reply: “1A”",
  );
});
it("hides questions for removed items", () =>
  expect(questions(remove(s, "goal"))).toHaveLength(2));
it.each(formats)(
  "keeps open fields and private notes separate in %s",
  (format) => {
    for (const tab of ["Brief", "Checklist"])
      expect(copy(s, tab, format)).toContain("Deadline: To be confirmed");
    expect(copy(s, "Questions", format)).not.toContain(sample.questions[0].why);
  },
);

it("preserves the exact answer and reply evidence when assigning a question by hand", () => {
  const question = s.questions[1];
  const reply = assign("Friday morning", question)!;
  const next = approve(s, items(s)[3], question, reply);
  expect(restore(JSON.stringify(next))).toEqual(next);
  expect(copy(next, "Brief", "Email")).toContain(
    "Client answered: “Friday morning”",
  );
});
it("reads common reply styles and never cuts the client's own words", () => {
  const read = (text: string) =>
    match(text, s.questions).map(({ raw, reply }) => [
      raw,
      reply?.optionId,
      reply?.answer,
    ]);
  expect(read("1) a\n2) b").map((r) => r[1])).toEqual(["A", "B"]);
  expect(read("1A,2B, 3A").map((r) => r[1])).toEqual(["A", "B", "A"]);
  expect(read("2. by Friday, 10am, 3A").map((r) => r[2])).toEqual([
    "by Friday, 10am",
    "I will",
  ]);
  expect(read("2 weeks")).toEqual([["2 weeks", undefined, undefined]]);
});
it("keeps an answer that starts with a number whole when the user picks its question", () => {
  const question = s.questions[1];
  const reply = assign("2 weeks", question)!;
  expect(reply).toMatchObject({
    optionId: null,
    answer: "2 weeks",
    replyQuote: "2 weeks",
  });
  const next = approve(s, items(s)[3], question, reply);
  expect(restore(JSON.stringify(next))).toEqual(next);
});
it("masks Indian phone formats but preserves dates, amounts and short sequences", () => {
  expect(
    mask("98765 43210, +91-98765-43210, 040-12345678, (040) 12345678"),
  ).toBe("[phone], [phone], [phone], [phone]");
  const leave =
    "15-01-2027, 2027-01-15, 10 000 000, 1 2 3 4 5 6 7, ₹ 1234567890, Rs. 1234567890, 1234567890 $, 12345678901234";
  expect(mask(leave)).toBe(leave);
});
it.each(formats)(
  "attributes both responsibility answers and marks unchecked facts in %s",
  (format) => {
    for (const raw of ["3A", "3B"]) {
      const { question, reply } = match(raw, s.questions)[0];
      const next = approve(s, items(s)[5], question!, reply!);
      for (const tab of ["Brief", "Checklist"]) {
        const text = copy(next, tab, format);
        expect(text).toContain("Client answered: “" + reply!.answer + "”");
        expect(text).toContain("(not approved yet)");
        expect(text).toContain("“work on phones”");
      }
      expect(copy(next, "Checklist", format)).toContain("Who provides what");
      expect(copy(approveAll(next), "Brief", format)).not.toContain(
        "(not approved yet)",
      );
    }
  },
);
it("keeps weak quotes for individual checks", () => {
  const weak = start({
    ...sample,
    items: sample.items.map((i, n) =>
      n === 0 ? { ...i, support: "weak" } : i,
    ),
  });
  expect(unchecked(weak)).toHaveLength(2);
  expect(unchecked(approveAll(weak)).map((i) => i.id)).toEqual(["project"]);
});
it("preserves own words, open choices and manual assignments", () => {
  const answers = match(
    "2. in 10 days, 1C - only cakes for events, 1C, 3C, Friday",
    s.questions,
  );
  expect(answers.map((m) => m.reply?.answer)).toEqual([
    "in 10 days",
    "only cakes for events",
    undefined,
    undefined,
    undefined,
  ]);
  expect(assign("C", s.questions[0])).toBeUndefined();
  expect(assign("Friday", s.questions[1])?.answer).toBe("Friday");
  for (const { reply, question } of answers.slice(0, 2)) {
    const next = approve(
      s,
      items(s).find((i) => i.id === question!.itemId)!,
      question!,
      reply!,
    );
    expect(restore(JSON.stringify(next))).toEqual(next);
    expect(
      restore(
        JSON.stringify({
          ...next,
          edits: [
            {
              ...next.edits[0],
              evidence: { question, reply: { ...reply, replyQuote: "1C" } },
            },
          ],
        }),
      ),
    ).toBeUndefined();
  }
});
it("keeps a confirmed claim until the user chooses a conflicting reply", () => {
  const current = change(
    s,
    items(s)[3],
    "confirmed",
    "Deadline",
    "Soon",
    "quickly",
  )!;
  const { question, reply } = match("2. in 10 days", current.questions)[0];
  expect(items(current)[3].value).toBe("Soon");
  const chosen = approve(current, items(current)[3], question!, reply!);
  expect(items(chosen)[3].value).toBe("in 10 days");
  expect(items(current)[3].quotes[0].text).toBe("quickly");
});

it("only reverses a rejected history traversal with unsaved input", async () => {
  const { returnOffset } = await import("../app/editor");
  for (const step of [-1, 1]) {
    expect(returnOffset(4, 4 + step, true, () => false)).toBe(-step);
    expect(returnOffset(4, 4 + step, true, () => true)).toBe(0);
    expect(
      returnOffset(4, 4 + step, false, () => {
        throw Error("unexpected prompt");
      }),
    ).toBe(0);
  }
});
