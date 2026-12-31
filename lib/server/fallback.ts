import { check, clientText, vagueWords } from "./check";
import { split } from "../split";
import { questions, kindOf, template, type Decisions } from "./rank";
import type { Review, Span } from "../contract";
import type { Reading } from "./read";
import { negative } from "./qualifiers";

const date =
  /\b(?:deadline|due|by|before|launch|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|asap|quickly|jaldi|urgent|soon|\d{1,2}[/-]\d{1,2}|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\b|जल्दी|कल|सोमवार|मंगलवार|बुधवार|गुरुवार|शुक्रवार|शनिवार|रविवार/iu;

function evidence(text: string, spans: Span[]) {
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
    if (negative.test(sentence)) {
      data.unclear.push({
        spanId,
        quote: sentence,
        topic: "Exclusions",
        decision: "features",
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
  const review = check(text, spans, evidence(text, spans), undefined, keys);
  review.source = "fallback";
  for (const item of review.items) {
    const { choices } = template(item, keys, kind);
    item.readings = { floor: choices[0], ceiling: choices[1] };
  }
  review.questions = questions(review.items, keys, kind);
  return review;
}
