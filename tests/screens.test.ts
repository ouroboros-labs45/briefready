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
it("matches only explicit choices", () => {
  expect(
    match("1. A 2. in 10 days", s.questions).map((m) => m.reply?.optionId),
  ).toEqual(["A", undefined]);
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
    "Reply “1A”",
  );
});
it("hides questions for removed items", () =>
  expect(questions(remove(s, "goal"))).toHaveLength(2));
it.each(formats)(
  "keeps open fields and private notes separate in %s",
  (format) => {
    for (const tab of ["Brief", "Checklist"])
      expect(copy(s, tab, format)).toContain("Deadline — To be confirmed");
    expect(copy(s, "Questions", format)).not.toContain(sample.questions[0].why);
  },
);
