import { mergeRepeatedCounts } from "./claims";
import { Review } from "../contract";
import { split } from "../split";
import { read } from "./read";
import { check, clientText } from "./check";
import { second } from "./second";
import { questions, kindFor, type Decisions, type Kind } from "./rank";
import { fallback } from "./fallback";
import { conflict } from "./conflict";
import { statements } from "./statements";

export async function review(
  text: string,
  drop: (code: string) => void = () => {},
  client?: string,
  attempt?: () => void,
  keys: Decisions = new Map(),
) {
  const chat = split(text);
  chat.identify(client);
  let result: Review;
  let kind: Kind;
  const pending = new Map<string, string>();
  try {
    const found = await read(text, chat, client, attempt);
    const { spans, data } = statements(text, chat.spans, found);
    kind = kindFor(clientText(text, spans), data);
    result = check(text, spans, data, drop, keys, "model", pending);
    if (!result.items.length) throw Error("empty");
  } catch {
    drop("read");
    return Review.parse(fallback(text, client, keys));
  }
  try {
    await second(result, drop, keys, kind, attempt, pending);
  } catch {
    drop("second");
    for (const item of result.items)
      if (item.label === "confirmed") item.support = "weak";
    result.questions = questions(result.items, keys, kind);
  }
  mergeRepeatedCounts(result);
  conflict(result, keys);
  const parsed = Review.safeParse(result);
  if (parsed.success) return parsed.data;
  console.error("review_contract");
  return Review.parse(fallback(text, client, keys));
}
