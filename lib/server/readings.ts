import type { Review } from "../contract";
import { negative } from "./qualifiers";
import type { Decisions } from "./rank";

// Comparing shared words such as "page" or "client" can let an unrelated
// alternative through. Keep the names and quantities of the actual work.
const filler = new Set(
  "a an the of for to by with on via in from as at their its our this that it and or but also only just no not without any there is are be been has have can may must should will would needs need needed want wants require requires required include includes including included allow allows enable enables support supports provide provides make create build add new client users user people visitors visitor customers customer website site web page pages feature features functionality ability able".split(
    " ",
  ),
);
function terms(text: string) {
  const words = text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return words
    .filter((w) => !filler.has(w))
    .map((word) => {
      if (/^(?:book|bookings?|reservations?|reserve|बुकिंग)$/.test(word))
        return "booking";
      if (/^(?:pay|payments?|paying|पेमेंट|भुगतान)$/.test(word)) return "payment";
      if (/^(?:ordering|orders?)$/.test(word)) return "order";
      if (/^(?:classes|class)$/.test(word)) return "class";
      if (/^(?:blogs?|ब्लॉग)$/.test(word)) return "blog";
      return word.replace(/ies$/, "y").replace(/([^s])s$/, "$1");
    });
}

const scopeKeys = new Set([
  "goal",
  "features",
  "pages",
  "deliverable",
  "size",
  "attendance",
]);

/** Build once, after the support check. A mismatch can only remove a suggestion. */
export function readingGuard(review: Review, keys: Decisions) {
  const required = new Set<string>();
  const needs = new Set<string>();
  const forbidden = new Set<string>();
  function exclude(text: string) {
    // A modifier alone is not the excluded work ("no online payments").
    for (const word of terms(text)) if (word !== "online") forbidden.add(word);
  }
  // Also catch a direct exclusion the model omitted. Never borrow builder words.
  for (const span of review.spans) {
    if (span.speaker !== "client") continue;
    for (const clause of review.text
      .slice(span.start, span.end)
      .split(/[,;]|\bbut\b/i)) {
      const negation = clause.search(negative);
      if (negation < 0) continue;
      // "Gallery without payment" excludes only the latter. In Hindi the
      // negation can follow the object, so keep the whole clause there.
      exclude(
        /^(?:no |without |skip |avoid |exclude |drop |remove |do not |don['’]t )/i.test(
          clause.slice(negation),
        )
          ? clause.slice(negation)
          : clause,
      );
    }
  }
  for (const item of review.items) {
    if (!item.claim || item.label !== "confirmed") continue;
    const key = keys.get(item.id) ?? "";
    if (key === "exclusions" || negative.test(item.claim)) {
      exclude(item.claim);
      continue;
    }
    if (
      item.section !== "features" &&
      !scopeKeys.has(key) &&
      !(
        item.section === "project" &&
        /\b(?:needs?|wants?|requires?|include[s]?|must)\b/i.test(item.claim)
      )
    )
      continue;
    for (const term of terms(item.claim)) required.add(term);
    // "A class booking page" is a booking, "a gallery with 12 photos" a gallery.
    for (const part of item.claim.split(/,|&|\band\b/i)) {
      const name = terms(part.split(/\b(?:with|of|for|in|from|to)\b/i)[0]).at(
        -1,
      );
      if (name) needs.add(name);
    }
  }
  return (reading: string, key: string) => {
    const offered = new Set(terms(reading));
    if ([...offered].some((word) => forbidden.has(word))) return false;
    if (
      forbidden.has("payment") &&
      /\b(?:checkout|upi|stripe|razorpay|paypal)\b/i.test(reading)
    )
      return false;
    if (
      forbidden.has("checkout") &&
      /\b(?:cart|payment|pay|upi)\b/i.test(reading)
    )
      return false;
    if (
      forbidden.has("login") &&
      /\b(?:accounts?|sign[- ]?in|log[- ]?in)\b/i.test(reading)
    )
      return false;
    if (!required.size) return true;
    // A style or content comparison need not restate the whole project,
    // but it must not remove part of it either.
    if (
      negative.test(reading) &&
      [...required].some((word) => offered.has(word))
    )
      return false;
    if (!scopeKeys.has(key)) return true;
    if (negative.test(reading)) return false;
    // A goal or a list of pages names each need, but not its details:
    // "Home, class booking, gallery" still covers "a gallery with 12 photos".
    if (key === "goal" || key === "pages")
      return [...needs].every((word) => offered.has(word));
    return [...required].every((word) => offered.has(word));
  };
}
