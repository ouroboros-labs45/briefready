import { check, vagueWords } from "./check";
import { split } from "../split";
import { questions } from "./rank";
import type { Review } from "../contract";

export function fallback(text: string): Review {
  const { spans } = split(text);
  const website =
    /\b(?:web(?:site|page)?|site|landing page|e-?commerce|wordpress|shopify)\b|वेबसाइट|वेबपेज/iu.test(
      text,
    );
  const review = check(text, spans, {
    website,
    client: "",
    facts: [],
    unclear: [],
    vague: [],
    relevant: [],
  });
  review.source = "fallback";
  for (const span of spans) {
    if (span.speaker !== "client") continue;
    for (const match of text.slice(span.start, span.end).matchAll(vagueWords)) {
      const start = span.start + match.index;
      const word = match[0];
      review.vague.push({
        itemId: null,
        quote: { spanId: span.id, start, end: start + word.length, text: word },
      });
    }
  }
  review.questions = questions(review.items);
  return review;
}
