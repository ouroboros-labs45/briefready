import { z } from "zod";
import type { Review } from "../contract";
import { ask } from "./model";
import {
  baselines,
  isDisputed,
  table,
  questions,
  rank,
  type Decisions,
  type Kind,
} from "./rank";
import { attributed, negative } from "./qualifiers";
import { covers, listedSize, oneProduct, withdrawals } from "./scope";

// The model may spell an estimate out to avoid a digits-only filter.
const estimate =
  /\p{Sc}|\d\s*k\b|\b(?:inr|usd|eur|gbp|rs|rupees?|dollars?|pounds?|euros?|lakhs?|crores?|thousand|haza+rs?)\b|रुपये|लाख|हजार/iu;
const duration =
  /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|a)\s*[- ]?\s*(?:hours?|days?|weeks?|months?)\b/i;
const line = z.string().trim().min(1).max(240);
const response = z.object({
  checks: z.array(
    z.object({
      id: z.string(),
      support: z.enum(["supported", "not sure", "no"]),
    }),
  ),
  readings: z.array(z.object({ id: z.string(), floor: line, ceiling: line })),
  questions: z.array(
    z.object({
      id: z.string(),
      question: line,
      choices: z.array(line).min(2).max(3),
    }),
  ),
});
function unique<T extends { id: string }>(list: T[]) {
  const map = new Map<string, T>();
  const duplicates = new Set<string>();
  for (const entry of list) {
    if (map.has(entry.id)) duplicates.add(entry.id);
    map.set(entry.id, entry);
  }
  for (const id of duplicates) map.delete(id);
  return map;
}
// A remark about the client or the message is not an option to choose.
const comment =
  /\bclient(?:['’]s)? (?:\w+ )?(?:may|might|could|wants?|needs?|expects?|has|is|states?)\b|\b(?:may|might|possibly|unclear|assumes?|suggestion)\b|^(?:no|none)\b[^\n]*\b(?:mentioned|specified|defined|provided|given|preference|beyond|process)\b|\bno\b[^\n]*\b(?:mentioned|specified|defined|stated)\b|\b(?:exists|is expected)\b/im;
/** "Gallery showcase only" when the client also confirmed a booking page. */
function belowRequest(floor: string, key: string | undefined, review: Review) {
  if (!["goal", "pages", "features", "deliverable"].includes(key ?? ""))
    return false;
  if (!/\b(?:only|just|without|no|single|one)\b/i.test(floor)) return false;
  const stems = (text: string) =>
    (text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).map((w) => w.slice(0, 5));
  const offered = new Set(stems(floor));
  return review.items.some(
    (i) =>
      i.label === "confirmed" &&
      i.section === "features" &&
      i.claim &&
      !negative.test(i.claim) &&
      !stems(i.claim).some(
        (w) =>
          offered.has(w) && !/^(?:clien|wants|needs|websi|page|pages)$/.test(w),
      ),
  );
}
export async function second(
  review: Review,
  drop: (code: string) => void,
  keys: Decisions,
  kind: Kind,
  attempt?: () => void,
  pending = new Map<string, string>(),
) {
  const result = await ask(
    response,
    `Return JSON. Check every non-null claim once by exact id. Its own quotes must prove every detail. Check full spans for corrections, conditions, contradictions, owner, negation, quantities, units and dates. Use supported only if entailed, no for invention or contradiction, not sure for ambiguity.
For each top id give one readings pair and one question with two concrete choices. Use short English phrases specific to this project. A reading is something the freelancer could make or agree for that same decision: floor is the smallest sensible option, ceiling a clearly bigger one, such as “Menu, hours and a map” and “Online orders with delivery slots”. Name the thing itself. Both must include everything the items already claim, so never offer less than the client asked for. Never describe the client, the message or what is unknown in a reading. Never offer unlimited work. Ask the client one unanswered decision ending in ? (under 15 words). Keep choices under 9 words. Respect all answers and exclusions. No numbers, prices, dates, promises, catch-alls or statements about missing information. Style concerns appearance only.`,
    {
      spans: review.spans
        .filter((s) => s.speaker === "client")
        .map((s) => ({ id: s.id, text: review.text.slice(s.start, s.end) })),
      items: review.items.map(({ id, topic, claim, quotes }) => ({
        id,
        decision: keys.get(id),
        topic,
        claim,
        quotes: quotes.map(({ spanId, text }) => ({ spanId, text })),
      })),
      top: rank(review.items, keys)
        .filter((i) => !isDisputed(i))
        .map((i) => i.id),
    },
    "second",
    attempt,
  );
  const checks = unique(result.checks);
  const readings = unique(result.readings);
  const drafts = unique(result.questions);
  const excluded = withdrawals(review.text, review.spans);
  for (const item of review.items) {
    if (item.label === "confirmed") {
      const verdict = checks.get(item.id)?.support;
      if (verdict === "supported") item.support = "ok";
      // No answer leaves the claim unchecked, so it still needs a person.
      else if (verdict !== "no") item.support = "weak";
      else {
        item.label = "unclear";
        item.claim = null;
        drop("support");
      }
    }
    const pair = readings.get(item.id);
    if (
      item.label !== "confirmed" &&
      !isDisputed(item) &&
      !item.quotes.some((q) => attributed.test(q.text)) &&
      pair &&
      // A price gap needs the client's number, not an idea from us.
      keys.get(item.id) !== "budget" &&
      !belowRequest(pair.floor, keys.get(item.id), review) &&
      !comment.test(pair.floor + "\n" + pair.ceiling) &&
      pair.floor.toLowerCase() !== pair.ceiling.toLowerCase() &&
      !estimate.test(pair.floor + " " + pair.ceiling) &&
      !duration.test(pair.floor + " " + pair.ceiling) &&
      !excluded.some(({ word }) =>
        (pair.floor + " " + pair.ceiling)
          .toLowerCase()
          .includes(word.toLowerCase()),
      ) &&
      !/\b(?:stated|unstated|unspecified|not (?:named|mentioned|specified)|S\d+)\b/i.test(
        pair.floor + " " + pair.ceiling,
      ) &&
      !(
        keys.get(item.id) === "style" &&
        /\bpages?\b/i.test(pair.floor + " " + pair.ceiling)
      )
    )
      item.readings = { floor: pair.floor, ceiling: pair.ceiling };
  }
  // Keep the earlier evidence if the second reader rejects the withdrawal.
  const settled = new Set(
    review.items.filter((i) => i.label === "confirmed").map((i) => i.id),
  );
  review.items = review.items.filter(
    (i) => !settled.has(pending.get(i.id) ?? ""),
  );
  for (const vague of review.vague)
    if (vague.itemId && !review.items.some((i) => i.id === vague.itemId))
      vague.itemId = null;
  for (const [id, draft] of drafts) {
    const values = [draft.question, ...draft.choices].join(" ");
    if (
      excluded.some(({ word }) =>
        values.toLowerCase().includes(word.toLowerCase()),
      ) ||
      (keys.get(id) === "style" && /\bpages?\b/i.test(values)) ||
      estimate.test(values) ||
      duration.test(values) ||
      !draft.question.endsWith("?") ||
      draft.question.split("?").length !== 2 ||
      /[\p{Sc}\p{N}]|\b(?:rs|inr|usd|price|guarantee|promise|something else|not sure|other|as agreed|will deliver)\b/iu.test(
        values,
      ) ||
      new Set(draft.choices.map((c) => c.toLowerCase())).size !==
        draft.choices.length
    )
      drafts.delete(id);
  }
  // The second pass may reject the only claim that answered a different key.
  for (const id of ["deliverable", "size"]) {
    if (
      !baselines[kind].includes(id) ||
      (id === "size" &&
        (oneProduct(review.items) ||
          (kind === "design" &&
            listedSize(review.items, review.text, review.spans)))) ||
      review.items.some((i) => keys.get(i.id) === id || covers(i, id))
    )
      continue;
    keys.set(id, id);
    review.items.push({
      id,
      section: table[id][0],
      topic: table[id][1],
      claim: null,
      label: "missing",
      quotes: [],
      readings: null,
      support: "unchecked",
    });
  }
  review.questions = questions(review.items, keys, kind, drafts);
}
