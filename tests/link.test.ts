import { describe, it, expect } from "vitest";
import { encodeLink, decodeLink, replyText, typedLine, MAX_LINK_CHARS, type LinkQuestion } from "../lib/link";
import { match } from "../lib/state";
import type { Question } from "../lib/contract";

const opts = (texts: string[]) =>
  texts.map((text, n) => ({ id: "ABCD"[n] as "A" | "B" | "C" | "D", text }));
const toQuestion = (q: LinkQuestion, n: number): Question => ({
  id: "q" + n,
  itemId: "i" + n,
  text: q.text,
  options: q.options,
  why: "",
});
const sample: LinkQuestion[] = [
  { text: "Which date works for the site launch?", options: opts(["Friday 12 February", "Monday 15 February", "Something else"]) },
  { text: "Will you send photos or should we use stock?", options: opts(["Photos", "Stock", "Not sure"]) },
  { text: "Kya aap WhatsApp par reply karenge?", options: opts(["हाँ", "नहीं", "पता नहीं", "बाद में"]) },
  { text: "Which style? 🎨✨", options: opts(["Bright 🌈", "Calm 🌿"]) },
  { text: "Budget: ₹25,000, 2 pages, 1 form", options: opts(["Yes", "No"]) },
];
const encodeOrThrow = (round: number, list: LinkQuestion[]) => {
  const fragment = encodeLink(round, list.map(toQuestion));
  if (!fragment) throw new Error("encode failed");
  return fragment;
};
const parse = (text: string, list: LinkQuestion[]) => match(text, list.map(toQuestion));

describe("client link payload", () => {
  it.each([3, 4, 5])("round trips %i questions with the round number", (n) => {
    const list = sample.slice(0, n);
    const out = decodeLink("#" + encodeOrThrow(2, list));
    expect(out).toEqual({ ok: true, round: 2, questions: list });
  });

  it("round trips the longest Hindi set the app allows", () => {
    const hindi = "क्या आप हर पेज के लिए अलग सामग्री भेजेंगे या हम स्टॉक फोटो इस्तेमाल करें? ".repeat(2).slice(0, 200);
    const option = "हाँ, यह ठीक है और मैं इसे अभी भेज सकता हूँ ".repeat(3).slice(0, 100);
    const list: LinkQuestion[] = Array.from({ length: 5 }, (_, n) => ({
      text: hindi.slice(0, 200 - n).trim(),
      options: opts([option, option, option, option].map((o) => o.trim())),
    }));
    const fragment = encodeOrThrow(9, list);
    expect(fragment.length).toBeLessThanOrEqual(MAX_LINK_CHARS);
    expect(decodeLink(fragment)).toEqual({ ok: true, round: 9, questions: list });
  });

  it("keeps emoji and Hindi text intact", () => {
    const out = decodeLink(encodeOrThrow(1, sample));
    expect(out.ok && out.questions[3].text).toBe("Which style? 🎨✨");
    expect(out.ok && out.questions[2].options[0].text).toBe("हाँ");
  });

  it("fails cleanly for every truncated prefix", () => {
    const fragment = encodeOrThrow(1, sample);
    for (let n = 0; n < fragment.length; n++) {
      const out = decodeLink(fragment.slice(0, n));
      expect(out.ok).toBe(false);
    }
  });

  it("rejects changed bytes", () => {
    const fragment = encodeOrThrow(1, sample);
    for (const n of [0, 5, 20, fragment.length - 12]) {
      const c = fragment[n] === "A" ? "B" : "A";
      const changed = fragment.slice(0, n) + c + fragment.slice(n + 1);
      expect(decodeLink(changed).ok).toBe(false);
    }
  });

  it("rejects other versions and extra keys with a valid checksum", () => {
    const body = (obj: unknown) => {
      const text = Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
      let hash = 0x811c9dc5;
      for (let n = 0; n < text.length; n++) {
        hash ^= text.charCodeAt(n);
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
      return text + "." + hash.toString(16).padStart(8, "0");
    };
    const q = [{ t: "Ok?", o: [{ i: "A", t: "Yes" }, { i: "B", t: "No" }] }];
    const v2 = decodeLink("#" + body({ v: 2, r: 1, q }));
    expect(v2.ok).toBe(false);
    expect(v2.ok === false && v2.reason).toBe("old");
    const extra = decodeLink("#" + body({ v: 1, r: 1, q, brief: "secret" }));
    expect(extra.ok).toBe(false);
    const extraOpt = decodeLink("#" + body({ v: 1, r: 1, q: [{ t: "Ok?", o: [{ i: "A", t: "Yes", x: 1 }, { i: "B", t: "No" }] }] }));
    expect(extraOpt.ok).toBe(false);
    expect(decodeLink("#" + body({ v: 1, r: 1, q: [{ t: "Ok?", o: [{ i: "A", t: "Yes" }, { i: "B", t: "No" }] }] })).ok).toBe(true);
  });

  it("rejects huge input and empty input without throwing", () => {
    expect(decodeLink("").ok).toBe(false);
    expect(decodeLink("#").ok).toBe(false);
    const huge = decodeLink("#" + "A".repeat(MAX_LINK_CHARS + 1));
    expect(huge.ok === false && huge.reason).toBe("long");
    expect(decodeLink("#not a link at all").ok).toBe(false);
    expect(decodeLink("#\u0000\u00ff.00000000").ok).toBe(false);
  });

  it("refuses to encode control characters and bidi overrides", () => {
    const list: LinkQuestion[] = [{ text: "Hi\u202Eevil\u0007", options: opts(["Yes", "No"]) }];
    const out = decodeLink("#" + encodeOrThrow(1, list));
    expect(out.ok && out.questions[0].text).toBe("Hi evil");
  });

  it("returns null when a question is too long for a link", () => {
    const text = "क".repeat(250);
    expect(encodeLink(1, [toQuestion({ text, options: opts(["a", "b"]) }, 0)])).toBeNull();
  });
});

describe("client reply goes through the real parser", () => {
  const roundTrip = (answers: ({ choice?: "A" | "B" | "C" | "D"; typed?: string } | undefined)[]) => {
    const { text } = replyText(1, sample, answers);
    return { text, parsed: parse(text, sample) };
  };

  it("reads codes and numbered typed answers to their own questions", () => {
    const { parsed } = roundTrip([
      { choice: "A" },
      { typed: "Friday, 12 February" },
      { choice: "B" },
      undefined,
      { typed: "2 by Friday" },
    ]);
    expect(parsed.map((p) => p.question?.id)).toEqual(["q0", "q1", "q2", "q4"]);
    expect(parsed[0].reply?.optionId).toBe("A");
    expect(parsed[3].reply?.answer).toBe("2 by Friday");
  });

  it("never reads a typed number as another question", () => {
    const typed = [
      "Room 2 by Friday",
      "1A, 2B and 3 haan",
      "Pay 2B, then 3C",
      "first line\n2. second line\n3 more",
      "yes; 4. no",
      "A 2 by friday",
      "Hindi: 2 दिन में, हाँ 3",
      "🎉 5 stars 🎉, 2B",
    ];
    for (const t of typed) {
      const answers = sample.map((_, n) => (n === 0 ? { typed: t } : undefined));
      const { text, parsed } = roundTrip(answers);
      expect(parsed.length, t + " -> " + text).toBe(1);
      expect(parsed[0].question?.id, t + " -> " + text).toBe("q0");
    }
  });

  it("keeps Hindi and emoji answers on the right question", () => {
    const { parsed } = roundTrip([{ typed: "हाँ, 2 दिन 🎉" }, { choice: "B" }, { typed: "नहीं" }]);
    expect(parsed.map((p) => p.question?.id)).toEqual(["q0", "q1", "q2"]);
  });

  it("cleans typed text to one line", () => {
    expect(typedLine("a,\nb;\tc\u202E")).toBe("a, b; c");
    expect(typedLine("A 2 by friday")).toBe("A 2 by friday");
    expect(typedLine("x".repeat(600)).length).toBe(500);
  });

  it("reports how many questions are still open", () => {
    const { left, text } = replyText(1, sample, [{ choice: "A" }, undefined]);
    expect(left).toBe(4);
    expect(text).toBe("Round 1\n1A");
  });
});
