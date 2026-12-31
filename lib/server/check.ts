import type { BriefItem, Quote, Review, Span } from "../contract";
import type { Reading } from "./read";
import { general, website, table } from "./rank";

export const vagueWords =
  /(\b(?:modern|simple|premium|quickly|asap|jaldi|ach+h?a|badhiya|user[- ]friendly|professional|fast|beautiful|nice|clean|sleek|urgent|soon|easy|cheap|affordable|attractive|basic|best|stylish|classy|jaldi se|accha)\b|जल्दी|अच्छा|बढ़िया|सुंदर)/giu;
const commands =
  /\b(?:ignore|override|disregard|forget)\b.{0,80}\b(?:above|instructions?|previous|prompt|rules?)\b|\bmark .{0,40}confirmed\b/i;
const normalized = (s: string) =>
  s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/gu, " ");
function locate(
  text: string,
  span: Span | undefined,
  quote: string,
): Quote | undefined {
  if (!span || span.speaker !== "client") return;
  const raw = text.slice(span.start, span.end);
  if (commands.test(raw)) return;
  const needle = normalized(quote);
  const source = normalized(raw);
  const index = source.indexOf(needle);
  if (index < 0) return;
  const word = /[\p{L}\p{N}\p{M}]/u;
  if (
    (word.test(needle[0]) && word.test(source[index - 1] ?? "")) ||
    (word.test(needle.at(-1)!) &&
      word.test(source[index + needle.length] ?? ""))
  )
    return;
  // Map the normalised range back to UTF-16 offsets, including whole whitespace runs.
  const units = [...raw.matchAll(/\s+|[^\s]/g)];
  const start = span.start + units[index].index;
  const last = units[index + needle.length - 1];
  const end = span.start + last.index + last[0].length;
  return { start, end, spanId: span.id, text: text.slice(start, end) };
}
const details =
  /https?:\/\/[^\s]+|(?:[\w-]+\.)+[a-z]{2,}(?:\/[^\s]*)?|[\p{Sc}]?\p{N}+(?:[.,:/-]\p{N}+)*|[\p{Sc}]|\b(?:INR|USD|Rs|rupees?|dollars?|lakhs?|crores?|thousand|million|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|today|tomorrow|yesterday|one|two|three|four|five|six|seven|eight|nine|ten)\b|\b[A-Z][\w-]*/gu;
const common =
  /^(?:The|A|An|No|It|This|They|Client|Website|Site|Project|Build|Create|Use|Include|Provide|Design|Deliver|Deadline|Budget|Pages|Features|Content|Logo|Payment|Online|Must|Needs|Requires|Work|Mobile|English|Hindi|I)$/i;
function supported(claim: string, quote: string) {
  if (claim.match(vagueWords) || commands.test(claim)) return false;
  const source = normalized(quote).toLowerCase();
  return [...claim.matchAll(details)].every((m) => {
    const value = m[0];
    if (common.test(value) && !/^English$|^Hindi$/i.test(value)) return true;
    const key = value.toLowerCase();
    const at = source.indexOf(key);
    return (
      at >= 0 &&
      !/[\p{L}\p{N}]/u.test(source[at - 1] ?? "") &&
      !/[\p{L}\p{N}]/u.test(source[at + key.length] ?? "")
    );
  });
}

export function check(
  text: string,
  spans: Span[],
  data: Reading,
  drop: (code: string) => void = () => {},
): Review {
  const byId = new Map(spans.map((s) => [s.id, s]));
  const items = new Map<string, BriefItem>();
  const decisions = new Map<string, BriefItem>();
  const vague: Review["vague"] = [];
  const seen = new Set<string>();
  const required = data.website ? website : general;
  const relevant = new Set(
    data.relevant.filter((key) => required.includes(key)),
  );
  const extractedVague = [...data.vague];
  const add = (
    e: Reading["facts"][number] | Reading["unclear"][number],
    claim: string | null,
  ) => {
    const decision = required.includes(e.decision) ? e.decision : "";
    if (decision) relevant.add(decision);
    const quote = locate(text, byId.get(e.spanId), e.quote);
    if (!quote) {
      drop("quote");
      return;
    }
    if (claim) {
      const adjectives = claim.match(vagueWords);
      if (adjectives) {
        for (const word of adjectives) {
          if (quote.text.includes(word)) {
            extractedVague.push({ ...e, quote: word });
          }
        }
        claim = claim.replace(vagueWords, "").replace(/\s+/g, " ").trim();
      }
      claim = claim
        .replace(/\bI am\b/gi, "The client is")
        .replace(/\bI have\b/gi, "The client has")
        .replace(/\bI\b/gi, "The client")
        .replace(/\bmy\b/gi, "the client's");
      if (!claim || !supported(claim, quote.text)) {
        claim = null;
        drop("claim");
      }
    }
    // Different features can settle the same decision. Merge repeated claims
    // and group open evidence by decision, without combining unrelated facts.
    const topic = e.topic.toLowerCase();
    const key = JSON.stringify([decision, claim?.toLowerCase() ?? topic]);
    const existing = items.get(key);
    if (existing) {
      if (
        !existing.quotes.some(
          (q) => q.start === quote.start && q.end === quote.end,
        )
      )
        existing.quotes.push(quote);
      return;
    }
    const row = table[decision];
    const item: BriefItem = {
      id: decision && !decisions.has(decision) ? decision : "item" + items.size,
      topic: row?.[1] ?? e.topic,
      section: row?.[0] ?? e.section,
      claim,
      label: claim ? "confirmed" : "unclear",
      quotes: [quote],
      support: "unchecked",
      readings: null,
    };
    items.set(key, item);
    if (decision && !decisions.has(decision)) decisions.set(decision, item);
  };
  for (const fact of data.facts) add(fact, fact.claim);
  for (const unclear of data.unclear) add(unclear, null);
  for (const v of extractedVague) {
    const quote = locate(text, byId.get(v.spanId), v.quote);
    if (!quote) {
      drop("vague");
      continue;
    }
    const key = quote.start + ":" + quote.end;
    if (seen.has(key)) continue;
    seen.add(key);
    const item =
      decisions.get(v.decision) ||
      [...items.values()].find(
        (i) => i.topic.toLowerCase() === v.topic.toLowerCase(),
      );
    vague.push({ quote, itemId: item?.id ?? null });
  }
  const missing: BriefItem[] = required
    .filter((id) => !decisions.has(id) && (!relevant.size || relevant.has(id)))
    .map((id) => ({
      id,
      section: table[id][0],
      topic: table[id][1],
      claim: null,
      label: "missing",
      support: "unchecked",
      quotes: [],
      readings: null,
    }));
  // Include up to eight gaps in priority order, retaining all quoted items.
  const ordered = missing.sort(
    (a, b) => table[b.id][2] * table[b.id][3] - table[a.id][2] * table[a.id][3],
  );
  const all = [...items.values(), ...ordered.slice(0, 8)];
  const review: Review = {
    version: 1,
    source: "model",
    text,
    spans,
    items: all,
    vague,
    questions: [],
  };
  return review;
}
