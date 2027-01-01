import type { Review, Span } from "../contract";
import { quantities, quantityOf, translated } from "./details";
import { fixedDate } from "./dates";
import { negative, proposal, reply } from "./qualifiers";
import { counts } from "./scope";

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
  if (!negative.test(quote)) return !/^no\s/i.test(claim);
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
const work = /^(?:reels?|posts?|blogs?)$/i;
/** Claims from Hindi and Hinglish quotes rely on the second check, since the words differ. */
export function namedScope(claim: string, quote: string, named = "") {
  if (
    /\binsta(?:gram)?\b/i.test(quote) &&
    /\breels?\b/i.test(claim) &&
    !/\breels?\b/i.test(quote)
  )
    return false;
  return (
    translated.test(quote) ||
    scope.every(
      ([term, source]) =>
        !term.test(claim) ||
        source.test(quote) ||
        // "Around 800 words each" is about the blog posts asked for before it.
        (work.test(claim.match(term)![0]) && source.test(named)),
    )
  );
}

const correction =
  /\b(?:actually|instead|correction|make (?:it|that)|change (?:it|that|to)|changed|scratch that|sorry|not \d+|update[d:]?|badal|ab)\b|बदल|अब/iu;
const day =
  /\b(?:today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/giu;
const days = (text: string) =>
  new Set((text.match(day) ?? []).map((d) => d.toLowerCase()));

/** "2 minutes" and "90 seconds" both say how long, so they can be compared. */
const lengths = (text: string) =>
  new Set(
    [
      ...text.matchAll(
        /([\p{L}\p{M}\p{N}.]+)[ -]*(seconds?|secs?|minutes?|mins?|hours?|hrs?|मिनट|सेकंड|घंटे?)(?![\p{L}\p{M}])/giu,
      ),
    ].map(
      (m) =>
        Number([...quantities(m[1])][0]) *
        (/^(?:h|घ)/i.test(m[2]) ? 3600 : /^(?:m|मि)/i.test(m[2]) ? 60 : 1),
    ),
  );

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
    const was = lengths(quote);
    const now = lengths(later);
    if (was.size === 1 && now.size === 1 && [...was][0] !== [...now][0])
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

const inTotal = /\b(?:in total|total|altogether|overall|in all|kul)\b|कुल/iu;
const separate =
  /\b(?:more|extra|another|additional|also|each|per|or|maybe|instead|only|first|later|phase|round|old|already|have|last|previous)\b/i;
/** "Design 3 posters. We need 5 posters in total." Both cannot be right. */
function competingCounts(text: string, spans: Span[]) {
  const said = new Map<string, { id: string; n: number; line: string }[]>();
  const numbers: number[] = [];
  for (const span of spans) {
    if (span.speaker !== "client") continue;
    const line = text.slice(span.start, span.end);
    for (const n of quantities(line)) numbers.push(Number(n));
    const found = [...counts(line)];
    // Two different items in one line, such as 3 posters and 2 flyers, can still
    // each be compared with a later total for the same item.
    for (const value of found) {
      const [n, noun] = value.split(" ");
      said.set(noun, [
        ...(said.get(noun) ?? []),
        { id: span.id, n: Number(n), line },
      ]);
    }
  }
  const disputed = new Map<string, string>();
  for (const entries of said.values()) {
    if (new Set(entries.map((e) => e.n)).size !== 2 || entries.length !== 2)
      continue;
    const [a, b] = entries;
    if (
      a.id === b.id ||
      entries.some(
        ({ line }) =>
          correction.test(line) ||
          separate.test(line) ||
          negative.test(line) ||
          proposal(line),
      )
    )
      continue;
    const high = Math.max(a.n, b.n);
    const low = Math.min(a.n, b.n);
    const total = entries.find((e) => inTotal.test(e.line));
    if (total) {
      // 3 posters, 2 for Holi, 5 in total adds up.
      if (total.n !== high || numbers.includes(high - low)) continue;
    } else if (
      entries.some((e) => /\b(?:for|from|with|by|on|in)\b/i.test(e.line))
    )
      continue;
    for (const e of entries) disputed.set(e.id, "size");
  }
  return disputed;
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
    const numbers = quantities(value);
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
  const disputed = competingCounts(text, spans);
  for (const [key, group] of groups)
    if (new Set(group.values()).size > 1)
      for (const id of group.keys()) disputed.set(id, key);
  return disputed;
}

/** "A gallery with 12 photos" already says "12 photos". Require containment
 * in both the claim and its source, so separate batches and owners stay apart.
 * Do this after support checks so the weaker check follows the surviving row.
 */
export function mergeRepeatedCounts(review: Review) {
  const work = review.items.filter(
    (item) =>
      item.label === "confirmed" &&
      item.claim &&
      (item.section === "features" || item.section === "project") &&
      !negative.test(item.claim),
  );
  const bareCount =
    /^(?:(?:the )?client (?:needs|wants|requires) )?(\d+ (?:photos?|images?|pictures?|videos?|reels?|posts?|posters?|flyers?|pages?|slides?|logos?|banners?|illustrations?))[.!]?$/i;
  const removed = new Set<string>();
  for (const count of work) {
    const phrase = count.claim!.match(bareCount)?.[1].toLowerCase();
    if (!phrase) continue;
    const full = work.filter(
      (row) =>
        !bareCount.test(row.claim!) &&
        !/\b(?:up to|at least|at most|each|per|provide|send|supply)\b/i.test(
          row.claim!,
        ) &&
        (" " + row.claim!.toLowerCase().replace(/[.,;!]/g, " ") + " ").includes(
          " " + phrase + " ",
        ) &&
        count.quotes.every((q) =>
          row.quotes.some(
            (source) =>
              source.spanId === q.spanId &&
              source.start <= q.start &&
              source.end >= q.end,
          ),
        ),
    );
    if (full.length !== 1) continue;
    const [row] = full;
    for (const quote of count.quotes) {
      if (
        !row.quotes.some((q) => q.start === quote.start && q.end === quote.end)
      )
        row.quotes.push(quote);
    }
    if (count.support !== "ok") row.support = "weak";
    for (const mark of review.vague)
      if (mark.itemId === count.id) mark.itemId = row.id;
    removed.add(count.id);
  }
  review.items = review.items.filter((item) => !removed.has(item.id));
}
