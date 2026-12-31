import { Review } from "../contract";
import { split } from "../split";
import { read } from "./read";
import { check } from "./check";
import { second } from "./second";
import { questions } from "./rank";
import { fallback } from "./fallback";

export async function review(
  text: string,
  drop: (code: string) => void = () => {},
) {
  const chat = split(text);
  let result: Review;
  try {
    const data = await read(text, chat);
    result = check(text, chat.spans, data, drop);
    if (!result.items.length) throw Error("empty");
  } catch {
    drop("read");
    return Review.parse(fallback(text));
  }
  try {
    await second(result, drop);
  } catch {
    drop("second");
    result.questions = questions(result.items);
  }
  const parsed = Review.safeParse(result);
  if (parsed.success) return parsed.data;
  console.error("review_contract");
  return Review.parse(fallback(text));
}
