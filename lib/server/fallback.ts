import { readingGuard } from "./readings";
import { check, clientText, vagueWords } from "./check";
import { split } from "../split";
import {
  questions,
  kindOf,
  isDisputed,
  readingsFor,
  type Decisions,
  type Kind,
} from "./rank";
import type { Review, Span } from "../contract";
import type { Reading } from "./read";
import { fixedDate, timing, missingMonth } from "./dates";
import { designPair } from "./scope";
import { attributed, conditional, negative, tentative } from "./qualifiers";

const money =
  /(?:₹|\brs\.?|\binr\b|\bbudget\b).{0,30}?\d|\b\d[\d,.]*\s*(?:lakhs?|rupees|hazaa?r)\b|(?:बजट|रु).{0,30}?\p{N}|(?<!\p{N})\p{N}[\p{N},.]*\s*(?:लाख|करोड़|हज़ार|हजार|रुपये|रुपए|रु)/iu;
const design =
  /\b(?:\d+\s+)?(?:logo|flyer|banner|poster|video|reel|brochure|illustration)s?\b|लोगो|वीडियो/iu;
const pages =
  /\b(?:(?:\d+|one|single|ek)[- ]page|\d+[- ]pages|landing page)\b/iu;
const amount =
  /\b\d+\s+(?:people|persons?|users?|guests?|students?|members?|log|logos?|posters?|banners?|flyers?|reels?|videos?|posts?|images?|photos?|products?|items?|designs?|slides?)\b/iu;
const files =
  /\b(?:png|svg|pdf|jpe?g|psd|figma|editable|source files?|print[- ]ready)\b/iu;
const attendance = /\b(?:check[- ]?in|rsvp|attendance)\b|उपस्थिति/iu;
const feature =
  /\b(?:contact form|registration form|gallery|login|blog|booking|online (?:payment|order(?:ing)?s?)|whatsapp button|newsletter|dashboard)\b/iu;
// "No more than 15,000" sets a limit. It leaves nothing out.
const limit = /\b(?:no|not) (?:more|less|later|earlier) than\b/iu;

function evidence(text: string, spans: Span[], kind: Kind) {
  const data: Reading = {
    client: "",
    website: false,
    relevant: [],
    facts: [],
    unclear: [],
    vague: [],
  };
  for (const span of spans) {
    if (span.speaker !== "client") continue;
    const sentence = text.slice(span.start, span.end);
    const spanId = span.id;
    const when = sentence.match(timing) ?? sentence.match(fixedDate);
    if (when || missingMonth(sentence)) {
      const quote =
        when && /^(?:asap|quickly|jaldi|urgent|soon|जल्दी)$/iu.test(when[0])
          ? when[0]
          : sentence;
      data.unclear.push({
        spanId,
        quote,
        topic: "Deadline",
        decision: "deadline",
        section: "dates",
      });
    }
    // Copy details the client wrote. They stay unclear until someone confirms.
    const excluded = negative.test(sentence);
    const details: [RegExp, string, Reading["unclear"][number]["section"]][] = [
      [pages, "pages", "features"],
      [amount, "size", "features"],
      [feature, "features", "features"],
    ];
    if (kind === "design") {
      details.push([design, "deliverable", "project"]);
      if (files.test(sentence)) details.push([/^[\s\S]+$/u, "handoff", "done"]);
    }
    if (kind === "campus") details.push([attendance, "attendance", "features"]);
    if (money.test(sentence))
      data.unclear.push({
        spanId,
        quote: sentence,
        topic: "Budget",
        decision: "budget",
        section: "constraints",
      });
    for (const [pattern, decision, section] of excluded ? [] : details) {
      const pair = decision === "deliverable" && designPair(sentence);
      const found = pair ? [pair] : sentence.match(pattern);
      if (found)
        data.unclear.push({
          spanId,
          quote:
            attributed.test(sentence) ||
            tentative.test(sentence) ||
            conditional.test(sentence) ||
            sentence.includes("?")
              ? sentence
              : found[0],
          topic: decision,
          decision,
          section,
        });
    }
    if (excluded && !limit.test(sentence)) {
      data.unclear.push({
        spanId,
        quote: sentence,
        topic: "Not included",
        decision: "exclusions",
        section: "features",
      });
    }
    for (const quote of new Set(sentence.match(vagueWords) ?? [])) {
      const decision = timing.test(quote) ? "deadline" : "style";
      data.vague.push({ spanId, quote, topic: decision, decision });
      if (decision === "style")
        data.unclear.push({
          spanId,
          quote,
          topic: "Style",
          decision,
          section: "constraints",
        });
    }
  }
  return data;
}

export function fallback(
  text: string,
  client?: string,
  keys: Decisions = new Map(),
): Review {
  const chat = split(text);
  chat.identify(client);
  const { spans } = chat;
  keys.clear();
  const kind = kindOf(clientText(text, spans));
  const review = check(
    text,
    spans,
    evidence(text, spans, kind),
    undefined,
    keys,
    "fallback",
  );
  const fits = readingGuard(review, keys);
  for (const item of review.items) {
    if (isDisputed(item)) continue;
    const pair = readingsFor(item, keys, kind);
    if (fits(pair.floor, item.id) && fits(pair.ceiling, item.id))
      item.readings = pair;
  }
  if (
    kind === "design" &&
    review.items.some(
      (i) => i.id === "deliverable" && i.quotes.some((q) => designPair(q.text)),
    )
  ) {
    review.items = review.items.filter(
      (i) => i.id !== "size" || i.label !== "missing",
    );
  }
  // "3 posters" already answers how many, so do not ask it twice.
  const counted = review.items.some(
    (i) =>
      keys.get(i.id) === "deliverable" &&
      i.quotes.some((q) => /\d/.test(q.text)),
  );
  review.questions = questions(
    review.items.filter((i) => !counted || keys.get(i.id) !== "size"),
    keys,
    kind,
  );
  return review;
}
