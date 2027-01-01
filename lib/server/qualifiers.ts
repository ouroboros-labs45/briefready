import type { Quote, Span } from "../contract";

export const negative =
  /\b(?:no(?!\s+problem\b)|not|[a-z]+n['’]t|dont|wont|do not|skip|avoid|leave out|without|except|instead of|nahi|nahin|nhi|nai|mat|bina|exclude[sd]?|never|cannot|cancel(?:led)?|drop|remove|scrap|omit)\b|नहीं|नही|मत|बिना|रद्द/iu;
/** "No, just a menu" says no to the line before. What follows is a yes. */
export const reply = (text: string) =>
  text.replace(
    /^\s*(?:no|nope|nahi|nahin|nhi|nai|na|नहीं|नही)\s*[,;.!–-]\s*/iu,
    "",
  );
const tentative =
  /\b(?:maybe|perhaps|possibly|probably|might|not sure|unsure|thinking (?:of|about)|shayad)\b|शायद|पहले.*सोचा/iu;
// "My colleague will approve, not me" settles who approves.
const contrast = /,\s*not\s+([\p{L}\p{N} ]{1,24})[.!]?$/iu;
const conditional =
  /\b(?:only if|unless|provided that|if|subject to)\b|अगर|यदि/iu;

// A request to perform work can be phrased as a question. A proposed
// price, schedule or optional extra still needs an answer.
export function proposal(clause: string) {
  const question =
    /\?|^\s*(?:kya\b|क्या|(?:can|could|would|will|should|do you|may|is|are|does|how|when|what|which)\b)|\b(?:ho (?:payega|paayega|jayega|sakt[ai] hai)|lag sakt[ai] hai|kar sakte ho)\b|सकत[ेीा] हैं|हो जाएगा/iu;
  if (!question.test(clause)) return false;
  const request =
    /^\s*(?:(?:can|could|would|will) you|would you mind)\s+(?:please\s+)?(?:build|create|design|make|write|translate|edit|photograph|shoot|draw|prepare|develop|produce|record|render|print|draft|illustrate|format|proofread|redesign|set up|put together)\b/i;
  return (
    !request.test(clause) ||
    /\b(?:extra|also|additional|as well|by|before|within|on (?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|for\s+(?:rs|inr))\b|\bfor\s+\d|[\p{Sc}]/iu.test(
      clause,
    )
  );
}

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
  const whole = sentence.slice(start, end).trim();
  let clause = whole;
  // A whole quote may cover two independent clauses. Only narrow it when
  // the positive claim names the positive side and avoids the excluded one.
  const parts = clause.split(/[,;]|\binstead of\b/i);
  if (
    parts.length === 2 &&
    !negative.test(claim) &&
    !conditional.test(clause)
  ) {
    const names = claim.toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? [];
    const mentions = (part: string) =>
      names.some((word) => part.toLowerCase().includes(word));
    if (
      !negative.test(parts[0]) &&
      (negative.test(parts[1]) ||
        proposal(parts[1]) ||
        /instead of/i.test(clause)) &&
      mentions(parts[0]) &&
      !mentions(parts[1])
    )
      clause = parts[0].trim();
    if (
      negative.test(parts[0]) &&
      !negative.test(parts[1]) &&
      !mentions(parts[0]) &&
      mentions(parts[1])
    )
      clause = parts[1].trim();
  }
  const price = clause.search(/\bfor\s+(?:\d|rs\b|inr\b)|[\p{Sc}]/iu);
  if (
    price > 0 &&
    proposal(clause) &&
    !proposal(clause.slice(0, price)) &&
    !/\p{N}|budget|price|cost|fee|rate/iu.test(claim)
  )
    clause = clause.slice(0, price).trim();
  const stated = other ? clause.replace(contrast, "") : clause;
  const neg = negative.test(reply(stated));
  const open =
    tentative.test(clause) ||
    proposal(clause) ||
    /\b(?:asked|asks|asking|wondered|wonders)\s+(?:if|whether)\b/i.test(claim);
  const condition = conditional.test(clause);
  const swapped =
    !!other &&
    !negative.test(claim) &&
    claim.toLowerCase().includes(other[1].trim().toLowerCase());
  if (!neg && !condition && !open && !swapped && whole === clause)
    return { quote, valid: true };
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
