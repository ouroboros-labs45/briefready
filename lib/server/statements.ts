import type { Span } from "../contract";
import type { Reading } from "./read";
import {
  attributed,
  conditional,
  negative,
  oldPlan,
  proposal,
  tentative,
} from "./qualifiers";

// A long message without punctuation is one span, and a doubt in it would
// count against every fact. The reader's own quotes show where one statement
// ends and the next begins, so cut between them. A doubt then counts only
// where it stands. When its owner is not clear, the statements stay together.

const count = (text: string) => text.split(/\s+/).filter(Boolean).length;
const words = (list: string) =>
  new RegExp(`(?<![\\p{L}\\p{M}])(?:${list})(?![\\p{L}\\p{M}])`, "iu");

const reported = words(
  "(?:(?:my|our|the|mer[aie]|hamar[aie])\\s+(?:[a-z]+\\s+){1,2}?|(?:he|she|they|someone)\\s+)(?:also\\s+)?(?:says?|said|thinks?|feels?|suggest(?:s|ed)|recommend(?:s|ed)|told|asked|bol\\p{L}*|keh\\p{L}*|kaha)",
);
const past = words(
  "(?:(?:i|we)\\s+)?(?:(?:was|were)\\s+(?:gonna|going\\s+to|thinking)|(?:(?:earlier|initially|originally|at\\s+first)\\s+)(?:i|we)|(?:i|we)\\s+(?:had\\s+)?thought|pehle|पहले)",
);
const refusal = words("no|dont|don['’]t|do\\s+not|without|never|skip|avoid");
const asking = words(
  "(?:can|could|would|will|should|do|does|is|are)\\s+(?:i|we|you|it|they|there)|kya|क्या",
);
// These end a statement: "..., not sure", "par dekhte hain".
const closing = words(
  "let['’]?s\\s+see|(?:will|ll)\\s+see|not\\s+sure(?:\\s+about\\s+(?:that|it|this))?|(?:nothing|not|nothing\\s+is)\\s+decided(?:\\s+on\\s+(?:that|it|this))?|(?:baad\\s+mein?\\s+)?(?:dekhte\\s+hain?|dekhenge|dekh\\s+lenge|sochenge)|(?:abhi\\s+)?pakka\\s+nahi(?:\\s+hai)?|(?:बाद\\s+में\\s+)?(?:देखते\\s+हैं|देखेंगे|सोचेंगे)|(?:अभी\\s+)?पक्का\\s+नहीं(?:\\s+है)?",
);
// The Hindi negative follows its object: "[text] mat daalna".
const hindiNo = words(
  "(?:nahi|nahin|nhi|mat|नहीं|नही|मत)(?:\\s+(?:chahiye|chaiye|hai|hona|karna|daalna|dalna|lagana|rakhna|चाहिए|है|करना|डालना|लगाना|रखना))?",
);
const tail =
  /^\s*(?:(?:chahiye|chaiye|hai|hain|hoga|hogi|karna|karni|चाहिए|है|हैं|होगा|होगी|करना|करनी)(?![\p{L}\p{M}])\s*)+/iu;
const list =
  /^(?:\s|[,&+]|(?<![\p{L}\p{M}])(?:and|or|nor|also|plus|with|a|an|the|some|by|for|in|on|within|under|to|of|aur|ya|bhi|ke|ki|ka|me|mein|और|या|भी|के|की|का|में)(?![\p{L}\p{M}]))*$/iu;
const preposition = /^\s*(?:by|for|within|under|in|on|before)\s/i;

const doubt = (text: string) =>
  tentative.test(text) ||
  oldPlan(text) ||
  conditional.test(text) ||
  attributed.test(text) ||
  reported.test(text) ||
  past.test(text);
const marked = (text: string) =>
  doubt(text) ||
  negative.test(text) ||
  asking.test(text) ||
  closing.test(text) ||
  proposal(text);

/** Where to cut the words between two quotes. Nothing when it is not clear. */
function between(gap: string) {
  let from = 0;
  for (const pattern of [closing, hindiNo]) {
    const rest = gap.slice(from);
    const m = rest.match(pattern);
    if (!m) continue;
    const end = m.index! + m[0].length;
    if (/^\s*(?:if|about|whether|ki|agar)\b/i.test(rest.slice(end))) return;
    from += end;
  }
  const rest = gap.slice(from);
  const next = [reported, past, refusal, asking]
    .map((p) => rest.search(p))
    .filter((at) => at >= 0);
  const at = next.length ? Math.min(...next) : -1;
  const unowned = at < 0 ? rest : rest.slice(0, at);
  if (marked(unowned) || conditional.test(rest) || closing.test(rest)) return;
  if (at >= 0) return from + at;
  return from || (gap.match(tail)?.[0].length ?? 0);
}

/** "if the price is under 2 lakh" alone: what depends on it is next to it. */
function dangling(text: string, before = "") {
  // The quote may start after the "if": "if the price is | under 2 lakh".
  const outside = before.match(conditional);
  const m = outside ?? text.match(conditional);
  if (!m || (!outside && count(text.slice(0, m.index)) > 2)) return false;
  if (outside) text = before + text;
  const rest = text.slice(m.index! + m[0].length);
  return !/\b(?:i|we|you|it|they)\s+(?:also\s+)?(?:want|need|would|will|can|could|should)\b|(?<![\p{L}\p{M}])(?:to|toh|तो)\s+\p{L}/iu.test(
    rest,
  );
}

type Part = { start: number; end: number };

function joins(a: string, gap: string, b: string, before = "") {
  if (dangling(a, before)) return true;
  if (
    dangling(b) &&
    !/(?<![\p{L}\p{M}])(?:and|aur|और)\s*$/iu.test(gap) &&
    !/^\s*(?:and|aur|और)\s/iu.test(b)
  )
    return true;
  // "my friend said chat | and payments", "can you do 4 pages | by friday"
  if (!list.test(gap)) return false;
  const inList =
    gap.trim() !== "" || /^(?:and|or|aur|ya|और|या)\s/iu.test(b.trim());
  const short = count(b) <= 5;
  if (
    (inList || preposition.test(b)) &&
    short &&
    !marked(b) &&
    (doubt(a) || asking.test(a)) &&
    !closing.test(a)
  )
    return true;
  if (inList && count(b) <= 3 && refusal.test(a)) return true;
  // "chat | and payments if the budget allows"
  const at = Math.min(
    ...[conditional, tentative]
      .map((p) => b.search(p))
      .map((i) => (i < 0 ? Infinity : i)),
  );
  return inList && at < Infinity && at > 0 && count(b.slice(0, at)) <= 4;
}

function cuts(sentence: string, quotes: Part[]) {
  const parts: Part[] = [];
  for (const q of [...quotes].sort((a, b) => a.start - b.start)) {
    const last = parts.at(-1);
    if (last && q.start < last.end) last.end = Math.max(last.end, q.end);
    else parts.push({ ...q });
  }
  const found: number[] = [];
  let open = 0;
  for (let i = 1; i < parts.length; i++) {
    const [a, b] = [parts[i - 1], parts[i]];
    const gap = sentence.slice(a.end, b.start);
    const at = between(gap);
    const left = sentence.slice(Math.max(open, 0), a.end);
    if (
      at === undefined ||
      joins(left, gap, sentence.slice(b.start, b.end)) ||
      // The gap may open the next statement: "but if | ..."
      joins(
        sentence.slice(a.start, a.end),
        gap,
        sentence.slice(b.start, b.end),
        sentence.slice(Math.max(open, parts[i - 2]?.end ?? 0), a.start),
      )
    )
      continue;
    let cut = a.end + at;
    while (/\s/.test(sentence[cut] ?? "")) cut++;
    found.push(cut);
    open = cut;
  }
  return found;
}

/** The same spans, with unpunctuated ones cut into the reader's statements. */
export function statements(text: string, spans: Span[], data: Reading) {
  const entries = [...data.facts, ...data.unclear];
  const moved = new Map<string, { id: string; text: string }[]>();
  const result: Span[] = [];
  for (const span of spans) {
    const sentence = text.slice(span.start, span.end);
    const plain =
      span.speaker === "client" &&
      !sentence.includes("?") &&
      Math.max(...sentence.split(/[,;]/).map(count)) >=
        (/[,;]/.test(sentence) ? 16 : 8) &&
      marked(sentence);
    const quotes = plain
      ? entries
          .filter((e) => e.spanId === span.id)
          .flatMap((e) => {
            const start = sentence.indexOf(e.quote);
            return start < 0 ? [] : [{ start, end: start + e.quote.length }];
          })
      : [];
    const places = quotes.length > 1 ? cuts(sentence, quotes) : [];
    const edges = [0, ...places, sentence.length];
    const list: { id: string; text: string }[] = [];
    for (let i = 0; i + 1 < edges.length; i++) {
      const value = sentence.slice(edges[i], edges[i + 1]).trimEnd();
      const id = "S" + (result.length + 1);
      result.push({
        ...span,
        id,
        start: span.start + edges[i],
        end: span.start + edges[i] + value.length,
      });
      list.push({ id, text: value });
    }
    moved.set(span.id, list);
  }
  const place = <T extends { spanId: string; quote: string }>(e: T): T => {
    const list = moved.get(e.spanId);
    const at = list?.find((s) => s.text.includes(e.quote)) ?? list?.[0];
    return at ? { ...e, spanId: at.id } : { ...e, spanId: "" };
  };
  return {
    spans: result,
    data: {
      ...data,
      facts: data.facts.map(place),
      unclear: data.unclear.map(place),
      vague: data.vague.map(place),
    },
  };
}
