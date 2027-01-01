import { describe, it, expect } from "vitest";
import { sample } from "../lib/sample";
import { approve, items, restore, start, questions, copied, draftReply, draftMatches, match, replyRound, selectedRound } from "../lib/state";
import { replyText, typedLine, type LinkQuestion } from "../lib/link";
import type { Question } from "../lib/contract";

const list: Question[] = [
  { id: "q1", itemId: "i1", text: "Blog?", options: [{ id: "A", text: "Yes" }, { id: "B", text: "No" }, { id: "C", text: "Later" }], why: "" },
  { id: "q2", itemId: "i2", text: "Pages?", options: [{ id: "A", text: "Five" }, { id: "B", text: "Ten" }], why: "" },
  { id: "q3", itemId: "i3", text: "Budget?", options: [{ id: "A", text: "Low" }, { id: "B", text: "High" }], why: "" },
  { id: "q4", itemId: "i4", text: "Style?", options: [{ id: "A", text: "Bright" }, { id: "B", text: "Calm" }], why: "" },
  { id: "q5", itemId: "i5", text: "Amount?", options: [{ id: "A", text: "Small" }, { id: "B", text: "Large" }], why: "" },
];
const answers = (text: string) => match(text, list);

describe("a reply that starts with Round N is read line by line", () => {
  it("keeps one numbered answer word for word", () => {
    const out = answers("Round 1\n5. Around 65k, max 2B, 3 by Friday; 4. yes");
    expect(out).toHaveLength(1);
    expect(out[0].question?.id).toBe("q5");
    expect(out[0].reply?.answer).toBe("Around 65k, max 2B, 3 by Friday; 4. yes");
  });
  it("keeps client words with commas, quotes, Hindi danda and emoji", () => {
    const text = 'Round 1\n1. "No blog, maybe later; ask me in March"\n2. 2 pages। हाँ 🎉\n3. “कम, बहुत कम”\n4. A 2 by friday';
    const out = answers(text);
    expect(out.map((o) => o.question?.id)).toEqual(["q1", "q2", "q3", "q4"]);
    expect(out[0].reply?.answer).toBe('"No blog, maybe later; ask me in March"');
    expect(out[1].reply?.answer).toBe("2 pages। हाँ 🎉");
    expect(out[2].reply?.answer).toBe("“कम, बहुत कम”");
    expect(out[3].reply?.answer).toBe("A 2 by friday");
  });
  it("reads codes on their own line", () => {
    // "5A, 1B" is one line, not a code, so it is not clear. It is never split.
    const out = answers("Round 1\n5A, 1B\n2A");
    expect(out[0].unclear).toBe(true);
    expect(out[1].question?.id).toBe("q2");
    expect(out[1].reply?.optionId).toBe("A");
  });
  it("accepts CRLF and the chat copy form of the round line", () => {
    const out = answers("[02/01/26, 10:12] Riya: Round 1\r\n1B\r\n2. Friday");
    expect(out.map((o) => o.question?.id)).toEqual(["q1", "q2"]);
    expect(out[0].reply?.optionId).toBe("B");
    expect(replyRound("[02/01/26, 10:12] Riya: Round 2\r\n1B")).toBe(2);
  });
  it("shows an invalid line as not clear, never dropped or joined", () => {
    const out = answers("Round 1\n1A\nmaybe later\n2. Ten\n3. 9 9");
    expect(out.map((o) => o.unclear ?? false)).toEqual([false, true, false, false]);
    expect(out[1].raw).toBe("maybe later");
    expect(out[2].reply?.answer).toBe("Ten");
  });
  it("treats a line for an unknown question as not clear", () => {
    const out = answers("Round 1\n9. yes");
    expect(out[0].question).toBeUndefined();
    expect(out[0].unclear).toBe(true);
  });
  it("keeps a long typed answer whole", () => {
    const long = "x".repeat(500);
    const out = answers("Round 1\n1. " + long);
    expect(out[0].reply?.answer).toBe(long);
  });
  it("keeps replies without a round line on today's reading", () => {
    expect(answers("1A, 2A").map((o) => o.question?.id)).toEqual(["q1", "q2"]);
    expect(replyRound("1A, 2A")).toBeUndefined();
  });
});

describe("two rounds in one paste", () => {
  it("leaves everything from the second round line on unmatched", () => {
    const out = answers("Round 1\n1A\nRound 2\n1B\n2. Friday");
    expect(out[0].question?.id).toBe("q1");
    expect(out[0].reply?.optionId).toBe("A");
    expect(out.slice(1).every((o) => o.question === undefined && o.unclear)).toBe(true);
    expect(out[1].note).toBe("Paste round 2 on its own");
    expect(out[2].note).toBe("Part of another round. Paste it on its own");
  });
  it("does the same in chat copy form", () => {
    const out = answers("[02/01/26, 10:12] Riya: Round 1\r\n1A\r\n[02/01/26, 10:14] Riya: Round 2\r\n1B");
    expect(out.map((o) => o.question?.id)).toEqual(["q1", undefined, undefined]);
    expect(out[1].note).toBe("Paste round 2 on its own");
  });
  it("matches nothing from a second round even when the first has no answers", () => {
    const out = answers("Round 1\nRound 2\n2B");
    expect(out.some((o) => o.question)).toBe(false);
  });
});

describe("the round line chooses the round", () => {
  const two = () => {
    const first = copied(start(sample), "2026-01-01");
    const firstQuestions = questions(first);
    const second = copied(first, "2026-01-02", firstQuestions.slice(0, 1));
    return { first, second, firstQuestions };
  };
  it("selects round 1 when round 2 is selected and round 1 is pasted", () => {
    const { second, firstQuestions } = two();
    expect(selectedRound(second)).toBe(2);
    const next = draftReply(second, "Round 1\n2B");
    expect(selectedRound(next)).toBe(1);
    const matches = draftMatches(next);
    expect(matches[0].question?.id).toBe(firstQuestions[1].id);
  });
  it("matches nothing for an unknown round and never uses the newest one", () => {
    const { second } = two();
    const next = draftReply(second, "Round 9\n1A");
    expect(draftMatches(next)).toEqual([]);
  });
  it("still lets the freelancer change the round by hand", () => {
    const { second } = two();
    const next = { ...draftReply(second, "Round 1\n1A"), replyRound: 2 };
    expect(selectedRound(next)).toBe(2);
  });
});

describe("the output of the client page", () => {
  const sampleList: LinkQuestion[] = [
    { text: "Blog?", options: [{ id: "A", text: "Yes" }, { id: "B", text: "No" }] },
    { text: "Pages?", options: [{ id: "A", text: "Five" }, { id: "B", text: "Ten" }] },
    { text: "Budget?", options: [{ id: "A", text: "Low" }, { id: "B", text: "High" }] },
    { text: "Style?", options: [{ id: "A", text: "Bright" }, { id: "B", text: "Calm" }] },
    { text: "Amount?", options: [{ id: "A", text: "Small" }, { id: "B", text: "Large" }] },
  ];
  it("sends exactly what the client typed, and it reads back word for word", () => {
    const typed = "Around 65k, max 2B, 3 by Friday; 4. yes";
    const { text } = replyText(2, sampleList, [undefined, undefined, undefined, undefined, { typed }]);
    expect(text).toBe("Round 2\n5. " + typed);
    const out = match(text, sampleList.map((q, n) => ({ ...list[n], text: q.text, options: q.options })));
    expect(out[0].reply?.answer).toBe(typed);
  });
  it("keeps a typed line break as the space the client saw", () => {
    expect(typedLine("No blog,\nmaybe later")).toBe("No blog, maybe later");
  });
});

describe("typed answers through approval and reload", () => {
  it.each(["A", "option B", "2B", "5A, 1B", "2 pages", "A 2 by Friday", "3. yes; 4. no", "हाँ। 🎉", "x".repeat(500)])(
    "keeps %s literal", (typed) => {
      const initial = copied(start(sample));
      const { text } = replyText(1, questions(initial), [{ choice: "C", typed }]);
      const s = draftReply(initial, text);
      const matches = draftMatches(s);
      expect(matches).toHaveLength(1);
      const { question, reply } = matches[0];
      expect(question).toEqual(questions(initial)[0]);
      expect(reply).toMatchObject({ optionId: null, answer: typed, replyQuote: "1. " + typed });
      const item = items(s).find(i => i.id === question!.itemId)!;
      const next = approve(s, item, question!, reply!);
      expect(next.history?.[0].reply.answer).toBe(typed);
      expect(restore(JSON.stringify(next))).toEqual(next);
    },
  );
  it("leaves uncertainty open and never falls back on a large round number", () => {
    const initial = copied(start(sample));
    expect(draftMatches(draftReply(initial, "Round 1\n1. not sure"))[0].reply).toBeUndefined();
    expect(draftMatches(draftReply(initial, "Round 10000\n1A"))).toEqual([]);
  });
});

it("matches a newly copied round to its own questions, never an older one", () => {
  const first = copied(start(sample));
  const pasted = draftReply(first, "Round 2\n1A");
  expect(draftMatches(pasted)).toEqual([]);
  const second = copied(pasted, "2026-01-02", questions(first).slice(1));
  expect(selectedRound(second)).toBe(2);
  expect(draftMatches(second)[0].question).toEqual(questions(first)[1]);
});

describe("round lines in copied chats", () => {
  it.each([
    "02/01/26, 10:12 - Riya: Round 1",
    "\u200e[02/01/26, 10:12] Riya: \u200fRound 1",
    "02/01/26, 10:12 PM - +91 11111 22222: Round 1",
  ])("keeps the right round in %s", (header) => {
    const first = copied(start(sample));
    const second = copied(first, "2026-01-02", questions(first).slice(1));
    const next = draftReply(second, header + "\r\n1. Friday, 2B; 3A");
    expect(selectedRound(next)).toBe(1);
    const matches = draftMatches(next);
    expect(matches).toHaveLength(1);
    expect(matches[0].question).toEqual(questions(first)[0]);
    expect(matches[0].reply?.answer).toBe("Friday, 2B; 3A");
    const mixed = answers("Round 2\n2A\n" + header + "\n1B");
    expect(mixed.at(-1)?.question).toBeUndefined();
  });
  it("never reads a pasted header after a greeting against the selected questions", () => {
    const out = answers("Hi, here you go\nRound 2\n1. Friday, 2A");
    expect(out.some((m) => m.reply)).toBe(false);
    expect(out[0].note).toBe("Paste round 2 on its own");
  });
});
