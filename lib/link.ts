import { z } from "zod";
import type { Question as ContractQuestion } from "./contract";

// A client link carries only the numbered questions and their choices.
// It lives after the # in the URL, so browsers never send it to a server.
// Layout: kind + base64url(bytes) + "." + 8 hex digits of FNV-1a over kind + base64url.
// Kind "z": deflate-raw of the JSON. Kind "u": the JSON as it is.
// JSON: [version, round, [[question, [option, ...]], ...]]. A 0 stands for
// the standard open choice "Something else / not sure", which may only be last.

export const LINK_VERSION = 1;
export const MAX_ROUND_QUESTIONS = 5;
export const MAX_QUESTION_CHARS = 200;
export const MAX_OPTION_CHARS = 100;
/** Longest link we create or accept (characters after the #). */
export const MAX_LINK_CHARS = 16000;
/** Longest JSON we will read, after decompressing. */
export const MAX_JSON_BYTES = 16000;
export const OPEN_CHOICE = "Something else / not sure";

const Text = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((t) => t === clean(t), "control or bidi characters");

const Question = z
  .tuple([
    Text(MAX_QUESTION_CHARS),
    z.array(z.union([Text(MAX_OPTION_CHARS), z.literal(0)])).min(2).max(4),
  ])
  .refine(([, options]) => options.slice(0, -1).every((o) => o !== 0), "open choice must be last");

const Payload = z.tuple([
  z.literal(LINK_VERSION),
  z.number().int().min(1).max(10_000),
  z.array(Question).min(1).max(MAX_ROUND_QUESTIONS),
]);

export type LinkQuestion = {
  text: string;
  options: { id: "A" | "B" | "C" | "D"; text: string }[];
};
export type Decoded =
  | { ok: true; round: number; questions: LinkQuestion[] }
  | { ok: false; reason: "empty" | "damaged" | "old" | "long" | "browser"; message: string };

const messages = {
  empty: "This link is empty. Ask for a new link.",
  damaged: "This link is cut or changed, so it can’t be read. Ask for a new link.",
  old: "This link is from an older version of BriefReady. Ask for a new link.",
  long: "This link is too large to open. Ask for a new link.",
  browser: "This browser can’t open this link. Ask for the questions in another way.",
};

/** Removes control characters and bidi overrides. Keeps emoji joiners and Hindi marks. */
export function clean(text: string) {
  return text.replace(/[\u0000-\u001F\u007F-\u009F\u2028-\u202E\u2066-\u2069]/g, " ");
}

function fnv(text: string) {
  let hash = 0x811c9dc5;
  for (let n = 0; n < text.length; n++) {
    hash ^= text.charCodeAt(n);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(body: string) {
  const base = body.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base + "=".repeat((4 - (base.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

/** Reads a deflate-raw stream, and stops as soon as it passes the limit. */
async function inflate(bytes: Uint8Array, limit: number) {
  const reader = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new RangeError("too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

async function deflate(bytes: Uint8Array) {
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The layout of a link, or null when a question is too long or does not fit. */
function pack(round: number, questions: ContractQuestion[]) {
  const list = questions.map((q) => [
    clean(q.text).trim(),
    q.options.map((o, i) => {
      if (o.id !== "ABCD"[i]) return null;
      const text = clean(o.text).trim();
      return i === q.options.length - 1 && text === OPEN_CHOICE ? 0 : text;
    }),
  ]);
  const parsed = Payload.safeParse([LINK_VERSION, round, list]);
  return parsed.success ? parsed.data : null;
}

/** True when the questions fit in a link. Checked without reading the browser. */
export function linkFits(questions: ContractQuestion[]) {
  return pack(1, questions) !== null;
}

/** Builds the link text after the #. Null when a question is too long for a link. */
export async function encodeLink(round: number, questions: ContractQuestion[]): Promise<string | null> {
  const payload = pack(round, questions);
  if (!payload) return null;
  const json = new TextEncoder().encode(JSON.stringify(payload));
  const compress = typeof CompressionStream !== "undefined";
  const bytes = compress ? await deflate(json) : json;
  const body = (compress ? "z" : "u") + toBase64Url(bytes);
  const fragment = body + "." + fnv(body);
  return fragment.length <= MAX_LINK_CHARS ? fragment : null;
}

/** Reads the text after the #. Never throws. */
export async function decodeLink(fragment: string): Promise<Decoded> {
  const fail = (reason: Exclude<Decoded, { ok: true }>["reason"]) => ({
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
  // Links from before the short layout start with another character.
  if (body[0] !== "z" && body[0] !== "u") return fail("old");
  let json: Uint8Array;
  try {
    const bytes = fromBase64Url(body.slice(1));
    if (body[0] === "z") {
      if (typeof DecompressionStream === "undefined") return fail("browser");
      json = await inflate(bytes, MAX_JSON_BYTES);
    } else {
      if (bytes.byteLength > MAX_JSON_BYTES) return fail("long");
      json = bytes;
    }
  } catch (error) {
    return fail(error instanceof RangeError ? "long" : "damaged");
  }
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json));
  } catch {
    return fail("damaged");
  }
  if (Array.isArray(value) && value[0] !== LINK_VERSION) return fail("old");
  const result = Payload.safeParse(value);
  if (!result.success) return fail("damaged");
  const [, round, list] = result.data;
  return {
    ok: true,
    round,
    questions: list.map(([text, options]) => ({
      text,
      options: options.map((o, i) => ({
        id: "ABCD"[i] as "A" | "B" | "C" | "D",
        text: o === 0 ? OPEN_CHOICE : o,
      })),
    })),
  };
}

export type Answer = { choice?: "A" | "B" | "C" | "D"; typed?: string };

/**
 * A typed answer as one plain line. Only control and bidi characters are
 * removed, so the text sent is the text the client typed.
 */
export function typedLine(text: string) {
  return clean(text).trim().slice(0, 500).trim();
}

/**
 * The reply the freelancer pastes: a "Round N" line, then one answer per line
 * ("1B" or "5. typed text"). Skipped questions are left out.
 */
export function replyText(
  round: number,
  questions: LinkQuestion[],
  answers: (Answer | undefined)[],
) {
  const lines: string[] = [];
  let left = 0;
  questions.forEach((_, n) => {
    const answer = answers[n];
    const typed = answer?.typed ? typedLine(answer.typed) : "";
    if (answer?.choice && answer.choice !== questions[n].options.at(-1)?.id)
      lines.push(n + 1 + answer.choice);
    else if (typed) lines.push(n + 1 + ". " + typed);
    else if (answer?.choice) lines.push(n + 1 + answer.choice);
    else left++;
  });
  return { text: ["Round " + round, ...lines].join("\n"), left };
}
