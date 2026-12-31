import { check, clientText, vagueWords } from "./check";
import { split } from "../split";
import {
  questions,
  kindOf,
  readingsFor,
  type Decisions,
  type Kind,
} from "./rank";
import type { Review, Span } from "../contract";
import type { Reading } from "./read";
import { negative } from "./qualifiers";

const money =
  /(?:₹|\brs\.?|\binr\b|\bbudget\b).{0,30}?\d|\d[\d,.]*\s*(?:lakhs?|rupees|hazaa?r)\b/iu;
const design =
  /\b(?:logo|flyer|banner|poster|video|reel|brochure|illustration)s?\b|लोगो|वीडियो/iu;
const pages = /\b\d+[- ]pages?\b/iu;
const amount =
  /\b\d+\s+(?:people|persons?|users?|guests?|students?|members?|log|logos?|posters?|banners?|flyers?|reels?|videos?|posts?|images?|photos?|products?|items?|designs?|slides?)\b/iu;
const feature =
  /\b(?:contact form|registration form|gallery|login|blog|booking|online (?:payment|order(?:ing)?s?)|whatsapp button|newsletter|dashboard)\b/iu;
const date =
  /\b(?:deadline|due|by|before|launch|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|asap|quickly|jaldi|urgent|soon|\d{1,2}[/-]\d{1,2}|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\b|जल्दी|कल|सोमवार|मंगलवार|बुधवार|गुरुवार|शुक्रवार|शनिवार|रविवार/iu;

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
    const timing = sentence.match(date);
    if (timing) {
      const quote = /^(?:asap|quickly|jaldi|urgent|soon|जल्दी)$/iu.test(
        timing[0],
      )
        ? timing[0]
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
    if (kind === "design") details.push([design, "deliverable", "project"]);
    if (money.test(sentence))
      data.unclear.push({
        spanId,
        quote: sentence,
        topic: "Budget",
        decision: "budget",
        section: "constraints",
      });
    for (const [pattern, decision, section] of excluded ? [] : details) {
      const found = sentence.match(pattern);
      if (found)
        data.unclear.push({
          spanId,
          quote: found[0],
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
    for (const match of sentence.matchAll(vagueWords)) {
      const quote = match[0];
      const decision = date.test(quote) ? "deadline" : "style";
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
  );
  review.source = "fallback";
  for (const item of review.items) {
    item.readings = readingsFor(item, keys, kind);
  }
  review.questions = questions(review.items, keys, kind);
  return review;
}
