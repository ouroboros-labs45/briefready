import { expect, test } from "vitest";
import { Review } from "../lib/contract";
import { sample } from "../lib/sample";

const broken = (change: (r: Review) => void) => {
  const copy = structuredClone(sample);
  change(copy);
  return Review.safeParse(copy).success;
};

test("the sample follows the contract", () =>
  expect(Review.safeParse(sample).success).toBe(true));

test.each<[string, (r: Review) => void]>([
  [
    "a quote the client never wrote",
    (r) => (r.items[0].quotes[0].text = "webshop"),
  ],
  ["a quote at the wrong place", (r) => (r.items[0].quotes[0].start += 1)],
  [
    "a quote from the wrong sentence",
    (r) => (r.items[0].quotes[0].spanId = "S2"),
  ],
  [
    "a quote from the builder's own message",
    (r) => (r.spans[0].speaker = "builder"),
  ],
  ["a confirmed item with no quote", (r) => (r.items[0].quotes = [])],
  [
    "an unclear item that states a claim",
    (r) => (r.items[2].claim = "One page"),
  ],
  [
    "a missing item with a quote",
    (r) => (r.items[4].quotes = r.items[0].quotes),
  ],
  [
    "a confirmed item with a suggested reading",
    (r) => (r.items[0].readings = { floor: "a", ceiling: "b" }),
  ],
  [
    "a question about a confirmed item",
    (r) => (r.questions[0].itemId = "project"),
  ],
  ["options out of order", (r) => r.questions[0].options.reverse()],
])("rejects %s", (_, change) => expect(broken(change)).toBe(false));
