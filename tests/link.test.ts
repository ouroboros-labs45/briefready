import { describe, it, expect, afterEach } from "vitest";
import { deflateRawSync } from "node:zlib";
import { encodeLink, decodeLink, replyText, typedLine, linkFits, MAX_LINK_CHARS, type LinkQuestion } from "../lib/link";
import { match } from "../lib/state";
import type { Question } from "../lib/contract";

const OPEN = "Something else / not sure";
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
  { text: "Which date works for the site launch?", options: opts(["Friday 12 February", "Monday 15 February", OPEN]) },
  { text: "Will you send photos or should we use stock?", options: opts(["Photos", "Stock", OPEN]) },
  { text: "Kya aap WhatsApp par reply karenge?", options: opts(["हाँ", "नहीं", "पता नहीं", OPEN]) },
  { text: "Which style? 🎨✨", options: opts(["Bright 🌈", OPEN]) },
  { text: "Budget: ₹25,000, 2 pages, 1 form", options: opts(["Yes", "No", OPEN]) },
];
const encodeOrThrow = async (round: number, list: LinkQuestion[]) => {
  const fragment = await encodeLink(round, list.map(toQuestion));
  if (!fragment) throw new Error("encode failed");
  return fragment;
};
const parse = (text: string, list: LinkQuestion[]) => match(text, list.map(toQuestion));

// Helpers that build links by hand, with a valid checksum.
function fnv(text: string) {
  let hash = 0x811c9dc5;
  for (let n = 0; n < text.length; n++) {
    hash ^= text.charCodeAt(n);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
const b64 = (bytes: Buffer) => bytes.toString("base64url");
const raw = (payload: unknown) => "u" + b64(Buffer.from(JSON.stringify(payload), "utf8"));
const packed = (payload: unknown) => "z" + b64(deflateRawSync(Buffer.from(JSON.stringify(payload), "utf8")));
const signed = (body: string) => "#" + body + "." + fnv(body);
const goodQuestion = [["Ok?", ["Yes", "No", 0]]];
const good = (questions: unknown[] = goodQuestion) => [1, 1, questions];

const realCompression = globalThis.CompressionStream;
const realDecompression = globalThis.DecompressionStream;
afterEach(() => {
  globalThis.CompressionStream = realCompression;
  globalThis.DecompressionStream = realDecompression;
});

describe("client link payload", () => {
  it.each([3, 4, 5])("round trips %i questions with the round number, compressed and plain", async (n) => {
    const list = sample.slice(0, n);
    const out = await decodeLink("#" + (await encodeOrThrow(2, list)));
    expect(out).toEqual({ ok: true, round: 2, questions: list });
    globalThis.CompressionStream = undefined as unknown as typeof CompressionStream;
    const plain = await encodeOrThrow(2, list);
    expect(plain[0]).toBe("u");
    expect(await decodeLink("#" + plain)).toEqual({ ok: true, round: 2, questions: list });
  });

  it("round trips the longest Hindi set the app allows, and prints the lengths", async () => {
    // Varied words, so compression cannot repeat its way to a short link.
    const words = "क्या आप हर पेज के लिए अलग सामग्री भेजेंगे या हम स्टॉक फोटो इस्तेमाल करें हाँ नहीं बजट तारीख रंग लोगो टेक्स्ट भुगतान दिन हफ्ता".split(" ");
    let seed = 7;
    const phrase = (length: number) => {
      let out = "";
      while (out.length < length) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        out += words[seed % words.length] + " ";
      }
      return out.slice(0, length).trim();
    };
    const list: LinkQuestion[] = Array.from({ length: 5 }, () => ({
      text: phrase(199) + "?",
      options: opts([phrase(100), phrase(100), phrase(100), OPEN]),
    }));
    const fragment = await encodeOrThrow(9, list);
    const plain = (globalThis.CompressionStream = undefined as never, await encodeOrThrow(9, list));
    console.log("hindi five questions:", fragment.length, "characters (plain", plain.length + ")");
    expect(plain.length).toBeLessThanOrEqual(MAX_LINK_CHARS);
    expect(await decodeLink("#" + fragment)).toEqual({ ok: true, round: 9, questions: list });
  });

  it("keeps the standard open choice out of the link and puts it back", async () => {
    const english = await encodeOrThrow(1, sample.slice(0, 5));
    globalThis.CompressionStream = realCompression;
    console.log("english five questions:", english.length, "characters");
    expect(english.length).toBeLessThan(700);
    expect(english).not.toContain("Something");
    const out = await decodeLink("#" + english);
    expect(out.ok && out.questions[0].options.at(-1)?.text).toBe(OPEN);
  });

  it("keeps emoji and Hindi text intact", async () => {
    const out = await decodeLink("#" + (await encodeOrThrow(1, sample)));
    expect(out.ok && out.questions[3].text).toBe("Which style? 🎨✨");
    expect(out.ok && out.questions[2].options[0].text).toBe("हाँ");
  });

  it("fails cleanly for every truncated prefix, in both kinds", async () => {
    for (const fragment of [await encodeOrThrow(1, sample), (globalThis.CompressionStream = undefined as never, await encodeOrThrow(1, sample))]) {
      for (let n = 0; n < fragment.length; n++) {
        const out = await decodeLink(fragment.slice(0, n));
        expect(out.ok, "prefix " + n).toBe(false);
      }
    }
  });

  it("rejects changed bytes", async () => {
    const fragment = await encodeOrThrow(1, sample);
    for (const n of [0, 5, 20, fragment.length - 12]) {
      const c = fragment[n] === "A" ? "B" : "A";
      const changed = fragment.slice(0, n) + c + fragment.slice(n + 1);
      expect((await decodeLink(changed)).ok).toBe(false);
    }
  });

  it("rejects other versions, extra keys and extra items with a valid checksum", async () => {
    expect(await decodeLink(signed(raw(good())))).toMatchObject({ ok: true });
    const v2 = await decodeLink(signed(raw([2, 1, goodQuestion])));
    expect(v2.ok === false && v2.reason).toBe("old");
    const oldObject = await decodeLink(signed(Buffer.from(JSON.stringify({ v: 1, r: 1 })).toString("base64url")));
    expect(oldObject.ok === false && oldObject.reason).toBe("old");
    expect((await decodeLink(signed(raw([1, 1, goodQuestion, "brief"])))).ok).toBe(false);
    expect((await decodeLink(signed(raw([1, 1, [["Ok?", ["Yes", "No", 0], "extra"]]])))).ok).toBe(false);
    expect((await decodeLink(signed(raw([1, 1, [["Ok?", ["Yes", "No", 0, "extra"]]]])))).ok).toBe(false);
  });

  it("rejects wrong types and misplaced open choices", async () => {
    const bad = [
      [1, "1", goodQuestion],
      [1, 1, [[5, ["Yes", "No"]]]],
      [1, 1, [["Ok?", ["Yes"]]]],
      [1, 1, [["Ok?", [0, "Yes", "No"]]]],
      [1, 1, [["Ok?", ["Yes", null]]]],
      [1, 1, []],
      [1, 0, goodQuestion],
    ];
    for (const payload of bad) {
      expect((await decodeLink(signed(raw(payload)))).ok, JSON.stringify(payload)).toBe(false);
    }
  });

  it("rejects huge and empty input without throwing", async () => {
    expect((await decodeLink("")).ok).toBe(false);
    expect((await decodeLink("#")).ok).toBe(false);
    const huge = await decodeLink("#" + "A".repeat(MAX_LINK_CHARS + 1));
    expect(huge.ok === false && huge.reason).toBe("long");
    expect((await decodeLink("#not a link at all")).ok).toBe(false);
    expect((await decodeLink("#\u0000\u00ff.00000000")).ok).toBe(false);
  });

  it("stops a compression bomb while reading", async () => {
    const zeros = Buffer.alloc(9_000_000, 0x41);
    const body = "z" + b64(deflateRawSync(zeros));
    expect(body.length).toBeLessThan(MAX_LINK_CHARS);
    const out = await decodeLink(signed(body));
    expect(out.ok === false && out.reason).toBe("long");
  });

  it("shows a clear message when the browser cannot unpack", async () => {
    const fragment = await encodeOrThrow(1, sample);
    globalThis.DecompressionStream = undefined as unknown as typeof DecompressionStream;
    const out = await decodeLink("#" + fragment);
    expect(out.ok === false && out.reason).toBe("browser");
  });

  it("strips control and bidi characters when making a link", async () => {
    const list: LinkQuestion[] = [{ text: "Hi\u202Eevil\u0007", options: opts(["Yes", "No"]) }];
    const out = await decodeLink("#" + (await encodeOrThrow(1, list)));
    expect(out.ok && out.questions[0].text).toBe("Hi evil");
  });

  it("says when a question is too long for a link", async () => {
    const text = "क".repeat(250);
    expect(linkFits([toQuestion({ text, options: opts(["a", "b"]) }, 0)])).toBe(false);
    expect(await encodeLink(1, [toQuestion({ text, options: opts(["a", "b"]) }, 0)])).toBeNull();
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
