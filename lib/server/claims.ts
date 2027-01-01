import type { Span } from "../contract";
import { quantities, quantityOf, translated } from "./details";
import { fixedDate } from "./dates";
import { negative, reply } from "./qualifiers";

const filler = new Set(
  "the and for with but not have has this that they them only just any all are can will want wants need needs needed client should would please include included chahiye hai hain nahi nahin nhi nai without skip avoid except instead".split(
    " ",
  ),
);
const words = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? [])
    .filter((word) => !filler.has(word))
    .map((word) => word.replace(/s$/, ""));

/** "No checkout" cannot support "Checkout, not a menu": the same thing must be left out. */
export function sameExclusion(claim: string, quoted: string) {
  const quote = reply(quoted).replace(
    /,\s*not\s+[\p{L}\p{N} ]{1,24}[.!]?$/iu,
    "",
  );
  if (!negative.test(quote)) return true;
  const excluded = new Set(words(quote));
  // A translated claim may share no words. The second check reads those.
  if (!words(claim).some((word) => excluded.has(word))) return true;
  return claim
    .split(/[,;.]|\b(?:and|but)\b/i)
    .some(
      (part) =>
        negative.test(part) && words(part).some((word) => excluded.has(word)),
    );
}

// Work a client must name before it can count as a fact.
const scope: [RegExp, RegExp][] = [
  [/\breels?\b/i, /reel/i],
  [/\bposts?\b/i, /post/i],
  [/\bcheckout\b/i, /checkout|cart|buy|pay|order|sell/i],
  [/\bpayments?\b/i, /pay|checkout|upi|razorpay|stripe/i],
  [/\b(?:bookings?|appointments?)\b/i, /book|appointment|reserv|slot/i],
  [/\bgaller(?:y|ies)\b/i, /galler|photo|picture|image|portfolio/i],
  [/\blog[- ]?in\b|\baccounts?\b/i, /log[- ]?in|sign[- ]?(?:in|up)|account/i],
  [/\bforms?\b/i, /form|enquir|inquir|contact|regist|survey/i],
  [/\b(?:online )?order(?:s|ing)\b/i, /order|buy|sell|shop|checkout/i],
  [/\bblogs?\b/i, /blog|article|post|news/i],
  [/\bdashboards?\b/i, /dashboard|admin|panel/i],
];
/** Claims from Hindi and Hinglish quotes rely on the second check, since the words differ. */
export function namedScope(claim: string, quote: string) {
  if (
    /\binsta(?:gram)?\b/i.test(quote) &&
    /\breels?\b/i.test(claim) &&
    !/\breels?\b/i.test(quote)
  )
    return false;
  return (
    translated.test(quote) ||
    scope.every(([term, source]) => !term.test(claim) || source.test(quote))
  );
}

const correction =
  /\b(?:actually|instead|correction|make (?:it|that)|change (?:it|that|to)|changed|scratch that|sorry|not \d+|update[d:]?|badal|ab)\b|बदल|अब/iu;
const day =
  /\b(?:today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/giu;
const days = (text: string) =>
  new Set((text.match(day) ?? []).map((d) => d.toLowerCase()));

/** The client's later words that change a number or day in this quote. */
export function correctedBy(
  text: string,
  spans: Span[],
  spanId: string,
  quote: string,
  claim: string,
) {
  // "A website" stands even if the same line gives a page count that changed.
  if (!quantities(claim).size && !days(claim).size) return;
  const at = spans.findIndex((s) => s.id === spanId);
  const said = quantityOf(quote);
  const values = quantities(quote);
  const saidDays = days(quote);
  return spans.slice(at + 1).find((span) => {
    if (span.speaker !== "client") return false;
    const later = text.slice(span.start, span.end);
    if (!correction.test(later)) return false;
    const laterDays = days(later);
    if (
      saidDays.size &&
      laterDays.size &&
      [...laterDays].some((d) => !saidDays.has(d))
    )
      return true;
    const next = quantityOf(later);
    for (const [unit, amount] of said)
      if (next.has(unit) && next.get(unit) !== amount) return true;
    // "Actually make it 3" names no unit, so it can only mean the line before.
    const nearest = spans
      .slice(at + 1, spans.indexOf(span))
      .every(
        (s) =>
          s.speaker !== "client" ||
          !quantities(text.slice(s.start, s.end)).size,
      );
    return (
      nearest &&
      values.size > 0 &&
      !next.size &&
      [...quantities(later)].some((v) => !values.has(v))
    );
  });
}

/** Repeated explicit totals can disagree even if a reader only returns one.
 * Keep milestones and per-piece prices separate from project-wide limits. */
export function competingAnswers(text: string, spans: Span[]) {
  const groups = new Map<string, Map<string, string>>();
  for (const span of spans) {
    if (span.speaker !== "client") continue;
    const line = text
      .slice(span.start, span.end)
      .toLowerCase()
      .replace(/[.!।]+$/u, "")
      .trim();
    if (
      line.length > 100 ||
      /[?;]|\b(?:per|each|for|from|or|if|maybe|plus|and)\b/i.test(line)
    )
      continue;
    const heading = line.match(
      /^(?:(?:our|my|the|total) )?(budget|deadline|due date|pages|बजट|डेडलाइन)(?=\s|[:=–-])\s*(?:is\b|[:=–-])?\s*/u,
    );
    if (!heading) continue;
    const key = /deadline|due date|डेडलाइन/u.test(heading[1])
      ? "deadline"
      : heading[1] === "pages"
        ? "pages"
        : "budget";
    const value = line.slice(heading[0].length);
    const numbers = quantities(value.replace(/(\d)\s*k\b/g, "$1 thousand"));
    const date = value.match(fixedDate)?.[0];
    const answer =
      key === "deadline"
        ? date
        : numbers.size === 1
          ? [...numbers][0]
          : undefined;
    if (!answer) continue;
    const group = groups.get(key) ?? new Map<string, string>();
    group.set(span.id, answer);
    groups.set(key, group);
  }
  const disputed = new Map<string, string>();
  for (const [key, group] of groups)
    if (new Set(group.values()).size > 1)
      for (const id of group.keys()) disputed.set(id, key);
  return disputed;
}
