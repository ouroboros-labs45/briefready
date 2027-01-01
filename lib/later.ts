import { split } from "./split";
import { items, status, type Item, type State } from "./state";
import {
  attributed,
  conditional,
  negative,
  tentative,
} from "./server/qualifiers";

type Comparison = {
  text: string;
  label:
    | "Approved wording"
    | "Possible change"
    | "Possible addition"
    | "Check manually";
  previous?: Item;
};
type Result =
  { rows: Comparison[]; error?: never } | { error: string; rows?: never };

// Only equality with the approved value can establish a repeat. A quote may
// include other, unapproved clauses, and a reply code has no meaning alone.
const literal = (text: string) => text.trim().replace(/[.।]$/u, "").trim();
const context =
  /\b(?:today|tomorrow|this week|next|later|yesterday|same|again|instead|that|it|they|these|those|yes|no problem|haan|kal|abhi)\b|कल|आज|फिर|वही/iu;
const change =
  /\b(?:change|replace|swap|remove|drop|cancel|instead|actually|now|increase|reduce|move|make (?:it|that)|rather than|badal|ab)\b|बदल|अब|हटाओ/iu;
const addition =
  /\b(?:add|include|also need|also want|extra|additional|bhi|chahiye)\b|जोड़|भी चाहिए/iu;
const skip = new Set(
  "and or for with the this that have are will has new need want needs wants client please should could can make create supply send provide use add include also only from just now instead extra additional need change another more without not our your their site website project work चाहिए भी लिए और नहीं करो करना please".split(
    " ",
  ),
);
// These variants only find a point to compare. They cannot mark a repeat.
function subject(word: string) {
  if (/^(?:book|bookings?|बुकिंग)$/.test(word)) return "booking";
  if (/^(?:pay|payments?|पेमेंट|भुगतान)$/.test(word)) return "payment";
  if (/^(?:orders?|ordering|ऑर्डर)$/.test(word)) return "order";
  if (/^(?:print|printing|प्रिंट)$/.test(word)) return "printing";
  if (/^(?:photos?|photographs?|फोटो)$/.test(word)) return "photo";
  if (/^(?:blogs?|ब्लॉग)$/.test(word)) return "blog";
  return word.replace(/([^s])s$/, "$1");
}
const terms = (text: string) =>
  new Set(
    (text.toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? [])
      .filter((word) => !skip.has(word))
      .map(subject),
  );
const numbers = (text: string) =>
  text.match(/\p{N}+(?:[.,]\p{N}+)*/gu)?.join(" ");
const deadline =
  /\b(?:deadline|due|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d))\b|तारीख/iu;
const budget = /\b(?:budget|price|cost)\b|बजट/iu;

export function compareLater(s: State, message: string): Result {
  if (message.length > 20000)
    return { error: "Compare up to 20,000 characters at a time." };
  const { spans, ambiguous } = split(message);
  if (
    ambiguous ||
    !spans.length ||
    spans.some((span) => span.speaker !== "client")
  )
    return {
      error: "Paste just the client’s new message, without other speakers.",
    };
  if (spans.length > 60)
    return { error: "Compare up to 60 sentences at a time." };
  const approved = items(s)
    .filter((i) => status(s, i).approved)
    .map((item) => ({
      item,
      words: terms(item.value),
    }));
  if (!approved.length)
    return { error: "Approve a point before comparing messages." };
  const rows = spans.map(({ start, end }): Comparison => {
    const text = message.slice(start, end);
    const words = terms(text);
    const exact = approved.filter(
      ({ item }) => literal(item.value) === literal(text),
    );
    const uncertain =
      /[?？]/.test(text) ||
      tentative.test(text) ||
      conditional.test(text) ||
      attributed.test(text);
    if (exact.length === 1 && !uncertain && !context.test(text) && words.size)
      return { text, label: "Approved wording", previous: exact[0].item };
    const candidates = approved.filter(
      ({ item, words: old }) =>
        [...words].some((word) => old.has(word)) ||
        (deadline.test(text) && item.section === "dates") ||
        (budget.test(text) && /budget/i.test(item.topic)),
    );
    const previous = candidates.length === 1 ? candidates[0].item : undefined;
    if (previous && !uncertain) {
      const before = numbers(previous.value);
      const after = numbers(text);
      if (
        change.test(text) ||
        negative.test(previous.value) !== negative.test(text) ||
        (before && after && before !== after)
      )
        return { text, label: "Possible change", previous };
    }
    if (
      !candidates.length &&
      words.size &&
      addition.test(text) &&
      !uncertain &&
      !change.test(text) &&
      !negative.test(text) &&
      !context.test(text)
    )
      return { text, label: "Possible addition" };
    return { text, label: "Check manually", previous };
  });
  return { rows };
}
