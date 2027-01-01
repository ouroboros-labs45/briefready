import { z } from "zod";
import type { Question } from "./contract";

// A client link carries only the numbered questions and their choices.
// It lives after the # in the URL, so browsers never send it to a server.
// Layout: base64url(JSON) + "." + 8 hex digits of FNV-1a over that text.

export const LINK_VERSION = 1;
export const MAX_ROUND_QUESTIONS = 5;
export const MAX_QUESTION_CHARS = 200;
export const MAX_OPTION_CHARS = 100;
/** Longest link we create (the longest Hindi set needs about 12,700) or accept (characters after the #). */
export const MAX_LINK_CHARS = 16000;

const Text = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((t) => t === clean(t), "control or bidi characters");

const Payload = z.strictObject({
  v: z.literal(LINK_VERSION),
  r: z.number().int().min(1).max(10_000),
  q: z
    .array(
      z.strictObject({
        t: Text(MAX_QUESTION_CHARS),
        o: z
          .array(
            z.strictObject({
              i: z.enum(["A", "B", "C", "D"]),
              t: Text(MAX_OPTION_CHARS),
            }),
          )
          .min(2)
          .max(4),
      }),
    )
    .min(1)
    .max(MAX_ROUND_QUESTIONS),
});

export type LinkQuestion = {
  text: string;
  options: { id: "A" | "B" | "C" | "D"; text: string }[];
};
export type Decoded =
  | { ok: true; round: number; questions: LinkQuestion[] }
  | { ok: false; reason: "empty" | "damaged" | "old" | "long"; message: string };

const messages = {
  empty: "This link is empty. Ask for a new link.",
  damaged: "This link is cut or changed, so it can’t be read. Ask for a new link.",
  old: "This link is from an older version of BriefReady. Ask for a new link.",
  long: "This link is too long. Ask for the questions in another way.",
};

/** Removes control characters and bidi overrides. Keeps emoji joiners and Hindi marks. */
export function clean(text: string) {
  return text.replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, " ");
}

function fnv(text: string) {
  let hash = 0x811c9dc5;
  for (let n = 0; n < text.length; n++) {
    hash ^= text.charCodeAt(n);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function toBase64Url(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(body: string) {
  const base = body.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base + "=".repeat((4 - (base.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/** Builds the link text after the #. Returns null when a question is too long for a link. */
export function encodeLink(round: number, questions: Question[]): string | null {
  const payload = {
    v: LINK_VERSION,
    r: round,
    q: questions.map((q) => ({
      t: clean(q.text).trim(),
      o: q.options.map((o) => ({ i: o.id, t: clean(o.text).trim() })),
    })),
  };
  const parsed = Payload.safeParse(payload);
  if (!parsed.success) return null;
  const body = toBase64Url(JSON.stringify(parsed.data));
  const fragment = body + "." + fnv(body);
  return fragment.length <= MAX_LINK_CHARS ? fragment : null;
}

/** Reads the text after the #. Never throws. */
export function decodeLink(fragment: string): Decoded {
  const fail = (reason: "empty" | "damaged" | "old" | "long") => ({
    ok: false as const,
    reason,
    message: messages[reason],
  });
  const raw = fragment.replace(/^#/, "");
  if (!raw) return fail("empty");
  if (raw.length > MAX_LINK_CHARS) return fail("long");
  const parts = raw.split(".");
  if (parts.length !== 2) return fail("damaged");
  const [body, check] = parts;
  if (!/^[A-Za-z0-9_-]+$/.test(body) || !/^[0-9a-f]{8}$/.test(check)) return fail("damaged");
  if (fnv(body) !== check) return fail("damaged");
  let json: unknown;
  try {
    json = JSON.parse(fromBase64Url(body));
  } catch {
    return fail("damaged");
  }
  if (!json || typeof json !== "object" || (json as { v?: unknown }).v !== LINK_VERSION)
    return fail("old");
  const result = Payload.safeParse(json);
  if (!result.success) return fail("damaged");
  return {
    ok: true,
    round: result.data.r,
    questions: result.data.q.map((q) => ({
      text: q.t,
      options: q.o.map((o) => ({ id: o.i, text: o.t })),
    })),
  };
}

export type Answer = { choice?: "A" | "B" | "C" | "D"; typed?: string };

/**
 * A typed answer as one plain line. Commas, semicolons and line breaks are
 * spaced out so the parser cannot read part of it as another question.
 */
export function typedLine(text: string) {
  const line = clean(text)
    .replace(/[,;]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500)
    .trim();
  // "A 2 by Friday" would read as choice A, then an answer to question 2.
  // Quotes stop the parser from reading a code at the start.
  return /^[A-Da-d](?=\s+(?:(?:&|and|aur)\s+)?\d)/.test(line) ? "“" + line + "”" : line;
}

/** Numbered reply text the existing parser reads. Skipped questions are left out. */
export function replyText(questions: LinkQuestion[], answers: (Answer | undefined)[]) {
  const lines: string[] = [];
  let left = 0;
  questions.forEach((_, n) => {
    const answer = answers[n];
    const typed = answer?.typed ? typedLine(answer.typed) : "";
    if (answer?.choice) lines.push(n + 1 + answer.choice);
    else if (typed) lines.push(n + 1 + ". " + typed);
    else left++;
  });
  return { text: lines.join("\n"), left };
}
