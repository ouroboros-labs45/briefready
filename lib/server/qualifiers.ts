import type { Quote, Span } from "../contract";

export const negative =
  /\b(?:no(?!\s+problem\b)|not|[a-z]+n['’]t|dont|wont|do not|skip|avoid|leave out|without|except|instead of|nahi|nahin|nhi|nai|mat|bina|exclude[sd]?|never|cannot)\b|नहीं|नही|मत|बिना/iu;
/** "No, just a menu" says no to the line before. What follows is a yes. */
export const reply = (text: string) =>
  text.replace(
    /^\s*(?:no|nope|nahi|nahin|nhi|nai|na|नहीं|नही)\s*[,;.!–-]\s*/iu,
    "",
  );
const tentative =
  /\b(?:maybe|perhaps|possibly|probably|might|not sure|unsure|thinking (?:of|about)|shayad)\b|शायद/iu;
// "My colleague will approve, not me" settles who approves.
const contrast = /,\s*not\s+([\p{L}\p{N} ]{1,24})[.!]?$/iu;
const conditional =
  /\b(?:only if|unless|provided that|if|subject to)\b|अगर|यदि/iu;

export function qualify(text: string, span: Span, quote: Quote, claim: string) {
  const sentence = text.slice(span.start, span.end);
  const left = quote.start - span.start;
  const right = quote.end - span.start;
  // Keep a clause intact. A comma after the condition may introduce the
  // actual request, so retain the condition if it precedes this clause.
  const before = sentence.slice(0, left);
  const after = sentence.slice(right);
  let start = Math.max(before.lastIndexOf(","), before.lastIndexOf(";")) + 1;
  if (conditional.test(before)) start = 0;
  const cut = after.search(/[,;]/);
  let end = cut === -1 ? sentence.length : right + cut;
  const other = sentence.match(contrast);
  if (other && right > other.index!) start = 0;
  if (conditional.test(after)) end = sentence.length;
  const clause = sentence.slice(start, end).trim();
  const stated = other ? clause.replace(contrast, "") : clause;
  const neg = negative.test(reply(stated));
  const open = tentative.test(clause);
  const condition = conditional.test(clause);
  const swapped =
    !!other &&
    !negative.test(claim) &&
    claim.toLowerCase().includes(other[1].trim().toLowerCase());
  if (!neg && !condition && !open && !swapped) return { quote, valid: true };
  const offset = span.start + sentence.indexOf(clause, start);
  return {
    quote: {
      ...quote,
      start: offset,
      end: offset + clause.length,
      text: clause,
    },
    valid:
      !open &&
      !swapped &&
      (!neg || negative.test(claim)) &&
      (!condition || conditional.test(claim)),
  };
}
