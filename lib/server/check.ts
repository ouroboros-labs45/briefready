import type { BriefItem, Quote, Review, Span } from "../contract";
import type { Reading } from "./read";
import { baselines, extras, kindFor, table, type Decisions } from "./rank";
import { detailsMatch, quantities } from "./details";
import { fixedDate, missingMonth } from "./dates";
import {
  attributed,
  negative,
  oldPlan,
  proposal,
  qualify,
  tentative,
} from "./qualifiers";
import {
  competingAnswers,
  correctedBy,
  namedScope,
  sameExclusion,
} from "./claims";
import {
  counts,
  listedSize,
  oneProduct,
  affectsWork,
  broaderExclusion,
  covers,
  settlesWork,
  withdrawals,
} from "./scope";

export const vagueWords =
  /(\b(?:modern|simple|premium|quickly|asap|jaldi|ach+h?a|badhiya|user[- ]friendly|professional|fast|beautiful|nice|clean|sleek|urgent|soon|easy|cheap|affordable|attractive|basic|best|stylish|classy|jaldi se|accha)\b|जल्दी|अच्छा|बढ़िया|सुंदर)/giu;
const vagueAdjective = new RegExp(
  "\\b(an?|the|one) (?:" +
    vagueWords.source +
    ")(?= (?!(?:and|or|but|look|design|style|feel|theme|vibe|one)\\b)[a-z])",
  "giu",
);
const commands =
  /\b(?:ignore|override|disregard|forget)\b.{0,80}\b(?:instructions?|prompts?|system rules?)\b|\bmark .{0,40}confirmed\b/i;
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
  if (source.length === raw.length) {
    const start = span.start + index;
    const end = start + needle.length;
    return { start, end, spanId: span.id, text: text.slice(start, end) };
  }
  const units = [...raw.matchAll(/\s+|[^\s]/g)];
  const start = span.start + units[index].index;
  const last = units[index + needle.length - 1];
  const end = span.start + last.index + last[0].length;
  return { start, end, spanId: span.id, text: text.slice(start, end) };
}
// What the client used to want is not part of the brief.
const history = /\b(?:initially|originally|previously|at first)\b/i;
const due = /\b(?:deadline|due|launch|by|before|ready|needed|deliver\w*)\b/i;

const firstPerson =
  /\b(?:i|me|my|mine|myself|we|us|our|ours|ourselves|main(?!\s+(?:goal|page|feature|purpose|menu)\b)|mera|meri|hum)\b|मैं|मेरा|मेरी|हम/iu;
function supported(claim: string, quote: string, named: string) {
  return (
    !claim.match(vagueWords) &&
    !commands.test(claim) &&
    !history.test(claim) &&
    !firstPerson.test(claim) &&
    detailsMatch(claim, quote) &&
    namedScope(claim, quote, named) &&
    sameExclusion(claim, quote) &&
    !broaderExclusion(claim, quote)
  );
}

export function clientText(text: string, spans: Span[]) {
  return spans
    .filter((s) => s.speaker === "client")
    .map((s) => text.slice(s.start, s.end))
    .join("\n");
}

export function check(
  text: string,
  spans: Span[],
  data: Reading,
  drop: (code: string) => void = () => {},
  keys: Decisions = new Map(),
  source: Review["source"] = "model",
  pending?: Map<string, string>,
): Review {
  const byId = new Map(spans.map((s) => [s.id, s]));
  const items = new Map<string, BriefItem>();
  const decisions = new Map<string, BriefItem>();
  const vague: Review["vague"] = [];
  const seen = new Set<string>();
  const kind = kindFor(clientText(text, spans), data);
  const relevant = new Set([
    ...baselines[kind],
    ...data.relevant.filter((key) => extras[kind].includes(key)),
  ]);
  const extractedVague = [...data.vague];
  const materials = new Set<string>();
  const removed = withdrawals(text, spans);
  const disputed = competingAnswers(text, spans);
  const corrected = new Set<string>();
  // What the client asks to have made, in the statements that hold no doubt.
  const made = data.facts
    .filter((f) => f.decision === "deliverable")
    .map((f) => byId.get(f.spanId))
    .map((s) => (s?.speaker === "client" ? text.slice(s.start, s.end) : ""))
    .filter(
      (s) =>
        !negative.test(s) && !tentative.test(s) && !oldPlan(s) && !proposal(s),
    )
    .join("\n");
  const add = (
    e: Reading["facts"][number] | Reading["unclear"][number],
    claim: string | null,
  ) => {
    let decision = Object.hasOwn(table, e.decision) ? e.decision : "";
    let quote = locate(text, byId.get(e.spanId), e.quote);
    if (!quote) {
      drop("quote");
      return;
    }
    const sentence = text.slice(
      byId.get(e.spanId)!.start,
      byId.get(e.spanId)!.end,
    );
    const conflict = disputed.get(e.spanId);
    // "A3, print ready" in the same line is not part of a disagreement on number.
    const dispute =
      conflict === "size" &&
      !(claim
        ? [...quantities(claim)].some((n) =>
            [...counts(sentence)].some((c) => c.startsWith(n + " ")),
          )
        : decision === "size" || decision === "deliverable")
        ? undefined
        : conflict;
    if (dispute) {
      if (claim) drop("disagreement");
      claim = null;
      decision = dispute;
      quote = locate(text, byId.get(e.spanId), sentence)!;
    }
    const day =
      missingMonth(sentence) &&
      /\p{N}/u.test(quote.text) &&
      (decision === "deadline" ||
        due.test(claim ?? "") ||
        missingMonth(quote.text));
    if (!decision && /\bbudget\b/i.test(claim ?? e.topic)) decision = "budget";
    if (
      claim &&
      negative.test(claim) &&
      removed.some((r) => r.spanId === e.spanId)
    )
      decision = "exclusions";
    if (day || (!decision && claim && fixedDate.test(claim) && due.test(claim)))
      decision = "deadline";
    if (decision) relevant.add(decision);
    if (
      (day && !missingMonth(quote.text)) ||
      (missingMonth(quote.text) && !missingMonth(sentence))
    )
      quote = locate(text, byId.get(e.spanId), sentence)!;
    if (
      !claim &&
      attributed.test(sentence) &&
      (!decision || decision === "features" || decision === "deliverable")
    )
      quote = locate(text, byId.get(e.spanId), sentence)!;
    const proposed = claim;
    let correction: Quote | undefined;
    if (
      claim &&
      /\b(?:mentions?|signs?|signed|name(?:d)?|signature)\b/i.test(claim) &&
      /^[\p{L}\p{M}.'’ -]+$/u.test(sentence) &&
      sentence.split(/\s+/).length <= 4 &&
      !/\b(?:name|brand|called|company|business|project|title)\b/i.test(
        sentence,
      )
    ) {
      drop("name");
      return;
    }
    if (claim) {
      // "A simple website" still asks for a website. Keep that much as the
      // claim and leave "simple" marked as vague.
      const adjectives = claim.match(vagueWords);
      claim = claim.replace(vagueAdjective, "$1");
      if (adjectives) {
        for (const word of adjectives) {
          if (quote.text.includes(word)) {
            extractedVague.push({ ...e, quote: word });
          }
        }
      }
      const qualified = qualify(
        text,
        byId.get(quote.spanId)!,
        quote,
        claim,
        decision,
      );
      quote = qualified.quote;
      if (day || !qualified.valid || !supported(claim, quote.text, made)) {
        claim = null;
        drop("claim");
      } else {
        const later = correctedBy(text, spans, quote.spanId, quote.text, claim);
        if (later) {
          claim = null;
          drop("corrected");
          correction = {
            spanId: later.id,
            start: later.start,
            end: later.end,
            text: text.slice(later.start, later.end),
          };
        }
      }
    }
    if (decision === "content") {
      if (/\blogo\b|लोगो/i.test(quote.text)) materials.add("logo");
      if (/\b(?:text|copy)\b|लिखावट/i.test(quote.text)) materials.add("text");
      if (/\b(?:photos?|images?|pictures?)\b|तस्वीर/i.test(quote.text))
        materials.add("photos");
      if (/\b(?:content|everything|all materials)\b|सामग्री/i.test(quote.text))
        materials.add("all");
    }
    // A point can't be both settled and open on the same words. A rejected
    // claim still shows, so a person can see what was left out.
    if (
      !proposed &&
      [...items.values()].some(
        (i) =>
          i.label === "confirmed" &&
          (!decision || keys.get(i.id) === decision) &&
          i.quotes.some((q) => q.start < quote.end && quote.start < q.end),
      )
    )
      return;
    // Different features can settle the same decision. Merge repeated claims
    // and group open evidence by decision, without combining unrelated facts.
    const topic = dispute ?? e.topic.toLowerCase();
    if (
      !claim &&
      decision &&
      [...items.values()].some(
        (i) =>
          i.label === "unclear" &&
          keys.get(i.id) === decision &&
          i.quotes.some(
            (q) => q.start === quote!.start && q.end === quote!.end,
          ),
      )
    )
      return;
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
      topic: dispute
        ? "Conflicting " +
          (dispute === "size" ? "quantity" : table[dispute][1].toLowerCase())
        : (row?.[1] ?? e.topic),
      section: row?.[0] ?? e.section,
      claim,
      label: claim ? "confirmed" : "unclear",
      quotes: correction ? [quote, correction] : [quote],
      support: "unchecked",
      readings: null,
    };
    items.set(key, item);
    if (correction) corrected.add(item.id);
    keys.set(item.id, decision);
    if (decision && !decisions.has(decision)) decisions.set(decision, item);
  };
  for (const [spanId, decision] of disputed) {
    const span = byId.get(spanId)!;
    add(
      {
        spanId,
        decision,
        quote: text.slice(span.start, span.end),
        section: table[decision][0],
        topic: decision,
      },
      null,
    );
  }
  for (const fact of data.facts) add(fact, fact.claim);
  // One sentence offered as evidence for many open decisions is evidence for
  // none of them. Those decisions are simply missing.
  const shared = new Map<string, Set<string>>();
  const evidenceKey = (e: Reading["unclear"][number]) =>
    JSON.stringify([e.spanId, e.quote]);
  for (const entry of data.unclear) {
    const key = evidenceKey(entry);
    const set = shared.get(key) ?? new Set<string>();
    set.add(entry.decision);
    shared.set(key, set);
  }
  for (const unclear of data.unclear) {
    if (shared.get(evidenceKey(unclear))!.size >= 3) {
      drop("shared");
      continue;
    }
    const span = byId.get(unclear.spanId);
    if (
      span &&
      /पहले.*सोचा/u.test(text.slice(span.start, span.end)) &&
      [...items.values()].some(
        (i) =>
          i.label === "confirmed" &&
          keys.get(i.id) === unclear.decision &&
          i.quotes.some(
            (q) =>
              q.start > span.end && /अब\s+(?:सिर्फ|केवल|बस).*चाहिए/u.test(q.text),
          ),
      )
    )
      continue;
    add(unclear, null);
  }
  // The model sometimes flags only a whole sentence as vague and omits
  // the open decision. Recover narrow, literal cues from client spans only.
  if (source === "model") {
    const cues =
      /\b(?:modern|sleek|stylish|classy|quickly|asap|jaldi|urgent|soon)\b|जल्दी/giu;
    for (const span of spans) {
      if (span.speaker !== "client") continue;
      const sentence = text.slice(span.start, span.end);
      // locate resolves the first occurrence of each literal in a sentence.
      const words = new Set<string>();
      for (const match of sentence.matchAll(cues)) {
        if (words.has(match[0])) continue;
        words.add(match[0]);
        const quote = match[0];
        const time = /^(?:quickly|asap|jaldi|urgent|soon|जल्दी)$/iu.test(quote);
        if (
          !time &&
          /\b(?:called|named|brand|company|name is)\s*$/i.test(
            sentence.slice(0, match.index),
          )
        )
          continue;
        const decision = time ? "deadline" : "style";
        const cue = {
          spanId: span.id,
          quote,
          decision,
          topic: table[decision][1],
          section: table[decision][0],
        };
        if (!decisions.has(decision)) add(cue, null);
        extractedVague.push(cue);
      }
    }
  }
  // An apparent withdrawal can only lower confidence. Only a separately
  // validated model fact can settle it, and only for the same work.
  for (const { spanId, word } of removed) {
    const later = byId.get(spanId)!;
    const exclusion = [...items.values()].find((i) =>
      settlesWork(i, word, spanId),
    );
    for (const [key, item] of items) {
      if (item.quotes[0].start >= later.start || !affectsWork(item, word))
        continue;
      if (
        exclusion &&
        !item.quotes.some((q) => /\b(?:and|aur)\b|और|[,;]/iu.test(q.text))
      ) {
        if (pending) pending.set(item.id, exclusion.id);
        else {
          items.delete(key);
          continue;
        }
      }
      item.label = "unclear";
      item.claim = null;
      item.quotes.push({
        spanId,
        start: later.start,
        end: later.end,
        text: text.slice(later.start, later.end),
      });
    }
  }
  // Only retire an earlier answer when a correction points to its replacement.
  for (const [key, item] of items) {
    const decision = keys.get(item.id)!;
    if (!decision) continue;
    // The reader may list the old answer as open instead of as a fact.
    const first = item.quotes[0];
    const later = corrected.has(item.id)
      ? item.quotes[1].spanId
      : item.label === "unclear" &&
          item.quotes.length === 1 &&
          ["size", "pages"].includes(decision)
        ? correctedBy(text, spans, first.spanId, first.text, first.text)?.id
        : undefined;
    if (!later) continue;
    const settled = [...items.values()].find(
      (i) =>
        i.label === "confirmed" &&
        keys.get(i.id) === decision &&
        i.quotes.some((q) => q.spanId === later),
    );
    if (!settled) continue;
    items.delete(key);
    decisions.set(decision, settled);
  }
  for (const v of extractedVague) {
    const quote = locate(text, byId.get(v.spanId), v.quote);
    if (!quote) {
      drop("vague");
      continue;
    }
    // A broad highlight obscures the actual vague word and adjacent links.
    if (
      source === "model" &&
      quote.text.split(/\s+/).length > 1 &&
      extractedVague.some(
        (other) =>
          other.spanId === v.spanId &&
          other.quote.length < v.quote.length &&
          v.quote.includes(other.quote),
      )
    )
      continue;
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
  const remaining = ["text", "photos"].filter((part) => !materials.has(part));
  if (
    materials.size &&
    !materials.has("all") &&
    remaining.length &&
    kind === "website"
  )
    relevant.add("copy");
  const missing: BriefItem[] = [...relevant]
    .filter(
      (id) =>
        !decisions.has(id) &&
        !(id === "deliverable" && [...disputed.values()].includes("size")) &&
        ![...items.values()].some((i) => covers(i, id)) &&
        !(
          id === "size" &&
          (oneProduct([...items.values()]) ||
            (kind === "design" && listedSize([...items.values()], text, spans)))
        ),
    )
    .map((id) => {
      keys.set(id, id);
      return {
        id,
        section: table[id][0],
        topic:
          id === "copy" && remaining.length
            ? "Who supplies " + remaining.join(" and ")
            : table[id][1],
        claim: null,
        label: "missing",
        quotes: [],
        readings: null,
        support: "unchecked",
      };
    });
  const ordered = missing.sort(
    (a, b) => table[b.id][2] * table[b.id][3] - table[a.id][2] * table[a.id][3],
  );
  const all = [...items.values(), ...ordered];
  const review: Review = {
    version: 1,
    source,
    text,
    spans,
    items: all,
    vague,
    questions: [],
  };
  return review;
}
