import type { BriefItem, Span } from "../contract";
import type { Reading } from "./read";
import { quantities } from "./details";
import { negative, proposal } from "./qualifiers";

const output =
  /\b(?:posters?|reels?|flyers?|logos?|banners?|brochures?|videos?|clips?|posts?|photos?|photographs?|images?|illustrations?|designs?|catalog(?:ue)?s?|shops?|stores?|websites?|sites?|menus?|reports?|presentations?|slides?|articles?|translations?|scripts?|cards?|podcasts?|documents?|invitations?|labels?|packaging|animations?|mockups?|prints?|landing pages?)\b|पोस्टर|रील|वीडियो|फोटो|लोगो|वेबसाइट|दुकान|कैटलॉग/giu;
const action =
  /\b(?:photograph|shoot|edit|translate|proofread|design|write|print|produce|illustrate|draw|record|film|build|create|make|deliver|prepare|develop|render|draft|format|paint|animate)\b/i;
const requesting =
  /\b(?:needs?|wants?|requires?|chahiye|chaiye|bana|banwa|karna)\b|चाहिए|बना|करना|^(?:please )?send\b/iu;
const nonWork =
  /^(?:price|budget|cost|deadline|time|date|feedback|review|approval|payment|access|details|information|help|assistance|support|team|job|work|hire|staffing|delivery|requirements?|source|footage|client|business|audience|customer|company|project|service|services|their|about|more|some|something|anything|someone|anyone|it|that|this|these|those|them)$/i;
function requestedObject(text: string) {
  const after = text.match(
    /\b(?:needs?|wants?|requires?|send)\s+(?:(?:a|an|the|some|my|our|your|new|to)\s+)*(?:\p{N}+\s+)?([\p{L}\p{M}]+)/iu,
  );
  const before = text.match(
    /([\p{L}\p{M}]+)\s+(?:chahiye|chaiye|bana|karna|चाहिए|बना|करना)/iu,
  );
  const noun = after?.[1] ?? before?.[1];
  return noun && !inputs.test(noun) && !nonWork.test(noun) ? unit(noun) : "";
}
const inputs =
  /^(?:staff|employees?|dealers?|people|clients?|customers?|users?|members?|students?|guests?|hours?|minutes?|days?|weeks?|months?|years?|seconds?|footage|source|raw|locations?|teams?|branches?|shops?|stores?|languages?|pages?|rounds?|revisions?|versions?|rupees?|lakh|crore|hazaa?r|k|am|pm|by|for|on|at|in|to|of|from|with|and|or|the|a|an|tak|ko|se|ka|ke|ki|baje)$/iu;
const unit = (word: string) => word.toLowerCase().replace(/s$/, "");
const outputs = (text: string) =>
  [...text.matchAll(output)].map((m) => unit(m[0]));

// Match a count to the object of the work, never just to a number in the
// sentence. For product photography the objects can be arbitrary nouns.
function counts(text: string) {
  const result = new Set<string>();
  for (const match of text.matchAll(
    /([\p{L}\p{M}\p{N}]+)[ -]+(?:insta(?:gram)? |social media |product |short |new |custom )?([\p{L}\p{M}]+)/giu,
  )) {
    const [, number, noun] = match;
    if (inputs.test(noun) || !quantities(number).size) continue;
    const before = text.slice(0, match.index);
    if (/\b(?:for|from|with|by|of|at|in|on)\s*$/i.test(before)) continue;
    if (outputs(noun).length || action.test(text) || requesting.test(text))
      result.add([...quantities(number)][0] + " " + unit(noun));
  }
  return result;
}

export function covers(item: BriefItem, decision: string) {
  if (
    item.label !== "confirmed" ||
    !item.claim ||
    negative.test(item.claim) ||
    item.section === "responsibilities" ||
    item.section === "dates" ||
    item.section === "constraints"
  )
    return false;
  const claim = item.claim;
  return item.quotes.some(({ text }) => {
    if (
      negative.test(text) ||
      /\b(?:share|provide|supply|upload|attach|own|receive)\b|\b(?:i|we|client)\s+(?:can |will )?(?:send|have)\b/i.test(
        text,
      )
    )
      return false;
    const given = counts(text);
    const claimed = counts(claim);
    const counted = [...given].some((value) => {
      if (claimed.size) return claimed.has(value);
      const noun = value.split(" ")[1];
      return claim
        .toLowerCase()
        .split(/\s+/)
        .some((word) => unit(word) === noun);
    });
    if (decision === "deliverable") {
      const object = requestedObject(text);
      return (
        outputs(claim).some((word) => outputs(text).includes(word)) ||
        (action.test(claim) && action.test(text)) ||
        counted ||
        (object !== "" &&
          claim
            .toLowerCase()
            .split(/\s+/)
            .some((word) => unit(word) === object))
      );
    }
    return decision === "size" && counted;
  });
}

const cancellation =
  /\b(?:cancel|drop|remove|skip|omit|scrap|no longer need|no need for|no|without|don't want|don't need|leave out|instead of)\s+(?:the |a |an |online )?([\p{L}\p{M}]+)|([\p{L}\p{M}]+)\s+(?:cancel(?:led)?|hata(?:o| do)?|nahi(?:n)?|nhi|mat|नहीं|नही|मत|हटा|रद्द)(?=\s|[,.;।!]|$)/giu;
const uncertain =
  /\b(?:maybe|might|perhaps|if|unless|should|could|would|consider|thinking|shayad)\b|शायद|अगर/iu;

export function withdrawals(text: string, spans: Span[]) {
  const removed = new Map<
    string,
    { spanId: string; quote: string; word: string }
  >();
  const mentioned = new Set<string>();
  for (const span of spans) {
    if (span.speaker !== "client") continue;
    const sentence = text.slice(span.start, span.end);
    if (uncertain.test(sentence) || sentence.includes("?")) continue;
    for (const part of sentence.split(/[,;]/)) {
      if (proposal(part) || uncertain.test(part)) continue;
      for (const match of part.matchAll(cancellation)) {
        const word = match[1] ?? match[2];
        if (
          !negative.test(part) &&
          /^(?:remove|cancel|drop|omit|scrap)\b/i.test(match[0])
        )
          continue;
        if (
          !outputs(word).length &&
          !/^(?:checkout|gallery|blog|payment|login|booking|chat|form|dashboard)$/i.test(
            unit(word),
          )
        )
          continue;
        if (mentioned.has(unit(word)))
          removed.set(unit(word), {
            spanId: span.id,
            quote: part.trim(),
            word,
          });
      }
      if (
        !negative.test(part) &&
        !/\b(?:cancel|drop|remove|scrap)\b/i.test(part)
      )
        for (const word of outputs(part)) removed.delete(word);
    }
    for (const word of sentence.match(/[\p{L}\p{M}]+/gu) ?? [])
      mentioned.add(unit(word));
  }
  return [...removed.values()];
}

export function retire(
  entry: Reading["facts"][number] | Reading["unclear"][number],
  removed: ReturnType<typeof withdrawals>,
  spans: Span[],
  text: string,
) {
  const at = spans.findIndex((s) => s.id === entry.spanId);
  if (at < 0) return [];
  // A past plan followed by an explicit switch isn't an unanswered request.
  const old = text.slice(spans[at].start, spans[at].end);
  if (
    /पहले.*सोचा/u.test(old) &&
    outputs(entry.quote).length &&
    spans
      .slice(at + 1)
      .some(
        (s) =>
          s.speaker === "client" &&
          /अब\s+(?:सिर्फ|केवल|बस).*चाहिए/u.test(text.slice(s.start, s.end)),
      )
  )
    return [];
  const later = removed.filter(
    (r) => spans.findIndex((s) => s.id === r.spanId) > at,
  );
  if (!later.length || negative.test(entry.quote)) return [entry];
  const cancelled = (value: string) =>
    later.some((r) =>
      (value.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).some(
        (word) => unit(word) === unit(r.word),
      ),
    );
  if (!cancelled(entry.quote)) return [entry];
  // Retain an independent output with its original count and exact words.
  const remaining = (value: string) =>
    value
      .split(/\s+(?:and|aur|और)\s+|[,;]/iu)
      .map((part) => part.trim())
      .filter((part) => !cancelled(part) && outputs(part).length);
  const kept = remaining(entry.quote);
  if (!("claim" in entry)) return kept.map((quote) => ({ ...entry, quote }));
  const claims = remaining(entry.claim);
  return kept.flatMap((quote) => {
    const claim = claims.find((part) =>
      outputs(part).some((word) => outputs(quote).includes(word)),
    );
    return claim ? [{ ...entry, quote, claim }] : [];
  });
}
