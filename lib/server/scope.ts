import type { BriefItem, Span } from "../contract";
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
export function counts(text: string) {
  const result = new Set<string>();
  for (const match of text.matchAll(
    /(?<![\p{L}\p{M}\p{N}])([\p{L}\p{M}\p{N}]+)[ -]+(?:insta(?:gram)? |social media |product |short |new |custom )?([\p{L}\p{M}]+)/giu,
  )) {
    const [, number, noun] = match;
    if (
      inputs.test(noun) ||
      /^(?:actors?|cast|models?|sides?|sided|walls?|floors?|anniversar(?:y|ies))$/i.test(
        noun,
      ) ||
      !quantities(number).size
    )
      continue;
    const before = text.slice(0, match.index);
    if (/\b(?:for|from|with|by|of|at|in|on)\s*$/i.test(before)) continue;
    if (outputs(noun).length || action.test(text) || requesting.test(text))
      result.add([...quantities(number)][0] + " " + unit(noun));
  }
  return result;
}

// Only a closed list of individually named design pieces settles quantity.
// "A poster for 15 people" and "a logo and some flyers" stay open.
export function designPair(sentence: string) {
  if (
    negative.test(sentence) ||
    proposal(sentence) ||
    /\b(?:or|maybe|perhaps|also|more|other|send|supply|provide|have)\b/i.test(
      sentence,
    )
  )
    return;
  const match = sentence.match(
    /\b(?:a|one) (logo|poster|flyer|banner|brochure|reel|video)\s+(?:and|&)\s+(?:a|one) (?:(?:two|double|single)[ -]sided )?(logo|poster|flyer|banner|brochure|reel|video)\b(?=\s*(?:[.!]|$|for\b|by\b))/i,
  );
  if (
    match &&
    outputs(sentence).filter((word) => word !== "design").length === 2
  )
    return match[0];
}

// "How many pieces?" makes no sense for an app or an online shop.
export function oneProduct(items: BriefItem[]) {
  const made = items.filter(
    (i) =>
      i.label === "confirmed" &&
      i.claim &&
      !negative.test(i.claim) &&
      (i.section === "features" || i.section === "project"),
  );
  return (
    made.some((i) =>
      /\b(?:needs?|wants?|build|built|create|develop(?:ed)?|requests?|make|made|is|an?)\b[^.]{0,40}\b(?:app|application|marketplace|platform|portal|dashboard|crm|erp|software|online (?:store|shop)|website|game)\b(?!\s+(?:launch|icon|logo|store|posters?|banners?|flyers?|posts?|videos?|screenshots?|articles?))/i.test(
        i.claim!,
      ),
    ) &&
    !made.some((i) =>
      outputs(i.claim!).some(
        (w) => !/^(?:shop|store|website|site|design)$/.test(w),
      ),
    )
  );
}

export function listedSize(items: BriefItem[], text: string, spans: Span[]) {
  return spans.some((span) => {
    if (span.speaker !== "client") return false;
    const pair = designPair(text.slice(span.start, span.end));
    return (
      pair &&
      outputs(pair).every((word) =>
        items.some(
          (i) =>
            i.label === "confirmed" &&
            i.claim &&
            !negative.test(i.claim) &&
            (i.section === "features" || i.section === "project") &&
            outputs(i.claim).includes(word) &&
            i.quotes.some(
              (q) => q.spanId === span.id && outputs(q.text).includes(word),
            ),
        ),
      )
    );
  });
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

// Only a complete withdrawal of a named object can challenge an earlier
// request. Modifiers, non-receipt and reference material are separate facts.
const cancellation =
  /^(?:(?:actually|please|now)\s+)*(?:cancel|drop|remove|skip|omit|scrap|do not add|no longer need|no need for|no|without|don't want|don't need|leave out|instead of)\s+(?:the |a |an |online )?([\p{L}\p{M}]+)(?:\s+please)?$/iu;
const reverse =
  /^([\p{L}\p{M}]+)\s+(?:cancel(?: karo| kar do|led)?|hata(?:o| do)?|mat lagana|nahi(?:n)?(?: chahiye)?|nhi(?: chahiye)?|नहीं(?: चाहिए)?|नही(?: चाहिए)?|हटा दो|रद्द(?: करो)?)$/iu;
function target(text: string) {
  const value = text.trim().replace(/[.!।]+$/u, "");
  return (value.match(cancellation) ?? value.match(reverse))?.[1];
}

export function withdrawals(text: string, spans: Span[]) {
  const removed = new Map<string, { spanId: string; word: string }>();
  const mentioned = new Set<string>();
  for (const span of spans) {
    if (span.speaker !== "client") continue;
    const sentence = text.slice(span.start, span.end);
    if (
      proposal(sentence) ||
      /\b(?:maybe|might|perhaps|if|unless|consider|thinking|shayad)\b|शायद|अगर/iu.test(
        sentence,
      )
    )
      continue;
    for (const part of sentence.split(
      /[,;]|\s+and keep\s+|\s+(?=instead of\b)/i,
    )) {
      let word = target(part);
      if (word === "it" && mentioned.size === 1) word = [...mentioned][0];
      if (word && mentioned.has(unit(word)))
        removed.set(unit(word), { spanId: span.id, word });
    }
    if (
      !negative.test(sentence) &&
      (action.test(sentence) ||
        requesting.test(sentence) ||
        /^(?:a |an |the )?[\p{L}\p{M}]+[.!।]?$/iu.test(sentence)) &&
      !/\b(?:reference|old|send|share|provide|supply|attach|received?)\b/i.test(
        sentence,
      )
    ) {
      for (const word of outputs(sentence)) {
        mentioned.add(word);
        removed.delete(word);
      }
    }
  }
  return [...removed.values()];
}

export function broaderExclusion(claim: string, quoted: string) {
  const word = target(claim);
  if (!word || !negative.test(quoted)) return false;
  if (
    /नहीं\s+मिल|नही\s+मिल|\b(?:nahi(?:n)?|nhi)\s+mil|\bnot received\b/iu.test(
      quoted,
    )
  )
    return true;
  if (
    !quoted.toLowerCase().includes(word.toLowerCase()) &&
    /\p{Script=Devanagari}/u.test(quoted)
  )
    return false;
  // A negative about a modifier or an unavailable asset cannot support
  // excluding the whole deliverable.
  return !quoted
    .split(/[,;]|\s+and keep\s+|\s+(?=instead of\b)/i)
    .some((part) => {
      const named = target(part);
      return named && unit(named) === unit(word);
    });
}

export function affectsWork(item: BriefItem, word: string) {
  if (
    item.claim &&
    (negative.test(item.claim) || !outputs(item.claim).includes(unit(word)))
  )
    return false;
  return item.quotes.some(
    (q) => outputs(q.text).includes(unit(word)) && !negative.test(q.text),
  );
}

export function settlesWork(item: BriefItem, word: string, spanId: string) {
  return (
    item.label === "confirmed" &&
    !!item.claim &&
    unit(target(item.claim) ?? "") === unit(word) &&
    item.quotes.some(
      (q) => q.spanId === spanId && !broaderExclusion(item.claim!, q.text),
    )
  );
}
