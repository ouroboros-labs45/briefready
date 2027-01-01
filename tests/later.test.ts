import { expect, it } from "vitest";
import { compareLater } from "../lib/later";
import { examples } from "../lib/examples";
import { sample } from "../lib/sample";
import {
  approve,
  approveAll,
  change,
  copied,
  draftMatches,
  draftReply,
  items,
  remove,
  start,
} from "../lib/state";

const bakery = approveAll(start(sample));
const design = approveAll(start(examples[1].review));

it("separates repeats, changes and new work without touching the brief", () => {
  const before = JSON.stringify(design);
  const result = compareLater(
    design,
    "No printing. Remove the flyer. Add a banner.",
  );
  expect(result.rows?.map((r) => [r.label, r.previous?.id])).toEqual([
    ["Approved wording", "printing"],
    ["Possible change", "art"],
    ["Possible addition", undefined],
  ]);
  expect(result.rows?.[1].previous?.quotes[0].text).toBe(
    "design a logo and a flyer for Paper Kite",
  );
  expect(JSON.stringify(design)).toBe(before);
});
it("compares only approved client answers, never decisions or earlier guesses", () => {
  const s = draftReply(
    copied(start(sample)),
    "Round 1\n1. Gallery with 12 photos",
  );
  const { question, reply } = draftMatches(s)[0];
  const item = items(s).find((i) => i.id === question!.itemId)!;
  const approved = approve(s, item, question!, reply!);
  const style = items(s).find((i) => i.id === "style")!;
  const next = change(
    approved,
    style,
    "decision",
    style.topic,
    "Red lettering",
    "",
  )!;
  const rows = compareLater(
    next,
    "Gallery with 12 photos. Make it 18 photos. Works on phones. Red lettering.",
  ).rows!;
  expect(rows.map((r) => r.label)).toEqual([
    "Approved wording",
    "Possible change",
    "Check manually",
    "Check manually",
  ]);
  expect(rows[1].previous?.evidence?.reply.replyQuote).toBe(
    "1. Gallery with 12 photos",
  );
  expect(
    compareLater(remove(next, item.id), "Gallery with 12 photos").error,
  ).toMatch(/Approve/);
});
it.each([
  "Works on phones?",
  "Works on phones and tablets.",
  "Maybe it works on phones.",
  "My sister thinks we should add a blog.",
  "The same again.",
  "1A",
  "कल तक चाहिए",
  "If we add a form.",
  "Do you think we can add a blog?",
])(
  "does not mistake partial or tentative wording for agreement: %s",
  (message) => {
    expect(compareLater(bakery, message).rows?.[0].label).toBe(
      "Check manually",
    );
  },
);
it("keeps Hindi and emoji intact", () => {
  expect(compareLater(bakery, "ब्लॉग भी चाहिए 🎨।").rows).toEqual([
    { label: "Possible addition", text: "ब्लॉग भी चाहिए 🎨।" },
  ]);
});
it("declines mixed speakers and oversized input instead of silently dropping words", () => {
  for (const text of [
    "Client: Works on phones.\nMe: Add a video.",
    "Asha: Send this.\nNira: No.",
    "x".repeat(20001),
    "Hello. ".repeat(61),
  ]) {
    expect(compareLater(bakery, text).error).toBeTruthy();
  }
});

it("points to an earlier exclusion without treating a new request as approved", () => {
  const [row] = compareLater(design, "Please print the artwork.").rows!;
  expect(row.label).toBe("Possible change");
  expect(row.previous?.value).toBe("No printing");
});
it("never matches a piece of an approved reply or a number without a subject", () => {
  const s = draftReply(
    copied(start(sample)),
    "Round 1\n1. No blog until we have copy",
  );
  const { question, reply } = draftMatches(s)[0];
  const item = items(s).find((i) => i.id === question!.itemId)!;
  const approved = approve(s, item, question!, reply!);
  for (const value of ["No blog", "Blog", "12", "Add a blog?"])
    expect(compareLater(approved, value).rows?.[0].label).not.toBe(
      "Approved wording",
    );
});
