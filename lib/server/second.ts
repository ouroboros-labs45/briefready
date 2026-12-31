import { z } from "zod";
import type { Review } from "../contract";
import { ask } from "./model";
import { questions, rank } from "./rank";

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
export async function second(review: Review, drop: (code: string) => void) {
  const result = await ask(
    response,
    `Check each confirmed claim against its quotes alone. Account for negation, names, quantities and who does what. Return supported, not sure or no. For each open item and each rejected claim, suggest lean and ambitious readings. For the top open IDs write a plain question about one decision with two or three distinct possible choices. No prices, invented facts, promises, dates or catch-all choices. Use the exact IDs once each.`,
    {
      items: review.items.map(({ id, topic, claim, quotes }) => ({
        id,
        topic,
        claim,
        quotes: quotes.map((q) => q.text),
      })),
      top: rank(review.items).map((i) => i.id),
    },
  );
  const checks = unique(result.checks);
  const readings = unique(result.readings);
  const drafts = unique(result.questions);
  for (const item of review.items) {
    if (item.label === "confirmed") {
      const verdict = checks.get(item.id)?.support;
      if (verdict === "supported") item.support = "ok";
      else if (verdict === "not sure") item.support = "weak";
      else {
        item.label = "unclear";
        item.claim = null;
        drop("support");
      }
    }
    const pair = readings.get(item.id);
    if (item.label !== "confirmed" && pair && pair.floor !== pair.ceiling)
      item.readings = { floor: pair.floor, ceiling: pair.ceiling };
  }
  for (const [id, draft] of drafts) {
    const values = [draft.question, ...draft.choices].join(" ");
    if (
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
  review.questions = questions(review.items, drafts);
}
