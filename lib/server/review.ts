import { Review } from "../contract";
import { split } from "../split";
import { read } from "./read";
import { check, clientText } from "./check";
import { second } from "./second";
import { questions, kindOf, type Decisions } from "./rank";
import { fallback } from "./fallback";
import { conflict } from "./conflict";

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
  let website = false;
  const pending = new Map<string, string>();
  try {
    const data = await read(text, chat, client, attempt);
    website = data.website;
    result = check(text, chat.spans, data, drop, keys, "model", pending);
    if (!result.items.length) throw Error("empty");
  } catch {
    drop("read");
    return Review.parse(fallback(text, client, keys));
  }
  const kind = kindOf(clientText(text, chat.spans), website);
  try {
    await second(result, drop, keys, kind, attempt, pending);
  } catch {
    drop("second");
    for (const item of result.items)
      if (item.label === "confirmed") item.support = "weak";
    result.questions = questions(result.items, keys, kind);
  }
  conflict(result, keys);
  const parsed = Review.safeParse(result);
  if (parsed.success) return parsed.data;
  console.error("review_contract");
  return Review.parse(fallback(text, client, keys));
}
