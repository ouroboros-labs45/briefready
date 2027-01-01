import { expect, it } from "vitest";
import { joints } from "../lib/run-on";
import { split } from "../lib/split";
import { fallback } from "../lib/server/fallback";
import { check } from "../lib/server/check";
import { detailsMatch } from "../lib/server/details";
import { kindOf, questions } from "../lib/server/rank";

const clinic =
  "ok so basically i want like a small website for my dental clinic four doctors each with a page and people should be able to book on whatsapp no payment stuff and my nephew said an app would be cool but lets see and it has to be live by end of march";
const pieces = (text: string) =>
  split(text).spans.map((s) => text.slice(s.start, s.end));

it("cuts a long message without punctuation where a new statement starts", () => {
  expect(pieces(clinic)).toEqual([
    "ok so basically i want like a small website for my dental clinic four doctors each with a page",
    "and people should be able to book on whatsapp",
    "no payment stuff",
    "and my nephew said an app would be cool but lets see",
    "and it has to be live by end of march",
  ]);
});
it("cuts Hinglish and Hindi after the verb", () => {
  expect(
    pieces(
      "bhai mujhe apne gym ke liye ek website chahiye aur usme booking ka option bhi hona chahiye budget 20k hai lekin payment gateway nahi chahiye",
    ),
  ).toEqual([
    "bhai mujhe apne gym ke liye ek website chahiye",
    "aur usme booking ka option bhi hona chahiye",
    "budget 20k hai",
    "lekin payment gateway nahi chahiye",
  ]);
  expect(
    pieces(
      "मुझे अपनी दुकान के लिए पांच पेज की वेबसाइट चाहिए और उसमें फोटो गैलरी भी होनी चाहिए लेकिन ऑनलाइन पेमेंट नहीं चाहिए",
    ),
  ).toHaveLength(3);
});
it.each([
  // short, or already punctuated
  "i need a website and it should have a menu",
  "We need a website for our clinic, and it should have four pages and people should be able to book there",
  // one list
  "i need a logo and a flyer and a banner and a poster and a menu card for my new cafe in pune",
  // a condition, a doubt, an old plan or another person's idea reaches further
  "if the budget is enough for everything we would like an app and it should have live chat and people should pay there",
  "maybe we could also try an app next year and it should have live chat and people should pay there too",
  "my nephew said we should have an app with everything and it should have live chat and people should pay there",
  "earlier i thought of an app for all our customers and it should have live chat and people should pay there",
  "pehle socha tha ek app banayenge sab customers ke liye jisme chat chahiye aur payment bhi hona chahiye tha",
  // a question covers all of it
  "can you make a website for my clinic with four pages and it should have booking by friday for 10k?",
  // the doubt belongs to what came before
  "i want a big online store for all of my handmade candles and gift boxes but maybe later this year",
])("leaves this whole: %s", (text) => {
  expect(joints(text)).toEqual([]);
});
it("reads each as one per person, and nothing more", () => {
  const quote = "four doctors each with a page";
  expect(detailsMatch("Four doctor pages, one per doctor.", quote)).toBe(true);
  expect(detailsMatch("One page for each doctor.", quote)).toBe(true);
  expect(detailsMatch("Two pages per doctor.", quote)).toBe(false);
  expect(detailsMatch("One page.", quote)).toBe(false);
  expect(detailsMatch("One page per doctor.", "four doctors")).toBe(false);
});
it("keeps a leading condition away from the work before it", () => {
  expect(
    pieces(
      "i run a tuition centre and i want a poster for new admissions and if the budget allows we would also like a short video and it should have student interviews",
    ),
  ).toEqual([
    "i run a tuition centre",
    "and i want a poster for new admissions",
    "and if the budget allows we would also like a short video and it should have student interviews",
  ]);
});
it("drops an old length once the client corrects it", () => {
  const result = read(
    "Need a wedding invite video, 2 minutes. Budget 15 to 20k. Actually make it 90 seconds.",
    [["make it 90 seconds", "The video is 90 seconds.", "size"]],
    [["2 minutes", "size"]],
  );
  expect(
    result.items.filter((i) => i.id === "size" || i.topic.startsWith("Size")),
  ).toMatchObject([{ label: "confirmed", claim: "The video is 90 seconds." }]);
});
it("does not treat a refused website or a two page menu as website work", () => {
  expect(kindOf("मुझे एक लोगो चाहिए\nलेकिन वेबसाइट नहीं चाहिए")).toBe("design");
  expect(kindOf("A logo and no website please")).toBe("design");
  expect(kindOf("Menu card chahiye, 2 page ka")).not.toBe("website");
  expect(kindOf("A website with no shop")).toBe("website");
});
it("keeps a condition with the work it limits", () => {
  const text =
    "i want a small website for my dental clinic in pune and we need an app but only if it is cheap";
  expect(pieces(text).at(-1)).toBe(
    "and we need an app but only if it is cheap",
  );
});

const read = (
  text: string,
  facts: [string, string, string][],
  unclear: [string, string][] = [],
) => {
  const { spans } = split(text);
  const at = (quote: string) =>
    spans.find((s) => text.slice(s.start, s.end).includes(quote))!.id;
  const entry = (quote: string, decision: string) => ({
    quote,
    decision,
    spanId: at(quote),
    topic: decision || "Business",
    section: "project" as const,
  });
  const keys = new Map<string, string>();
  const review = check(
    text,
    spans,
    {
      client: "",
      website: false,
      relevant: [],
      vague: [],
      unclear: unclear.map(([q, d]) => entry(q, d)),
      facts: facts.map(([q, claim, d]) => ({ ...entry(q, d), claim })),
    },
    undefined,
    keys,
  );
  review.questions = questions(review.items, keys, "design");
  return review;
};
const confirmed = (r: ReturnType<typeof read>) =>
  r.items.filter((i) => i.label === "confirmed").map((i) => i.claim);

it("judges doubt on the statement it belongs to", () => {
  const result = read(clinic, [
    [
      "website for my dental clinic",
      "The client wants a website for a dental clinic.",
      "deliverable",
    ],
    [
      "four doctors each with a page",
      "Each of the four doctors has a page.",
      "pages",
    ],
    [
      "people should be able to book on whatsapp",
      "People can book on WhatsApp.",
      "features",
    ],
    ["no payment stuff", "No payment features.", "exclusions"],
    ["an app would be cool", "The client wants an app.", "features"],
  ]);
  expect(confirmed(result)).toHaveLength(4);
  expect(confirmed(result)).not.toContain("The client wants an app.");
});
it("shows two different totals for the same item as one open point", () => {
  const text =
    "Please design 3 posters for our book fair. We need 5 posters in total, A3 size, print ready.";
  for (const facts of [
    [["5 posters in total", "The client needs 5 posters in total.", "size"]],
    [
      ["design 3 posters", "The client wants 3 posters.", "deliverable"],
      ["5 posters in total", "The client needs 5 posters in total.", "size"],
      ["A3 size", "The posters are A3 size.", "handoff"],
    ],
  ] as [string, string, string][][]) {
    const result = read(text, facts);
    const open = result.items.filter((i) => i.topic.startsWith("Conflicting"));
    expect(open).toHaveLength(1);
    expect(open[0].quotes).toHaveLength(2);
    expect(confirmed(result).join()).not.toMatch(/[35] posters/);
    expect(result.questions[0].text).toBe("Do you need 3 or 5 posters?");
    expect(result.questions[0].options.slice(0, 2).map((o) => o.text)).toEqual([
      "3 posters",
      "5 posters",
    ]);
    expect(result.items.some((i) => i.id === "deliverable")).toBe(false);
  }
  expect(
    fallback(text).items.some((i) => i.topic.startsWith("Conflicting")),
  ).toBe(true);
});
it.each([
  "Design 3 posters. Actually make it 5 posters.",
  "Design 3 posters for Diwali and 2 for Holi. We need 5 posters in total.",
  "Design 3 posters for Diwali. Design 5 posters for Holi.",
  "Design 3 posters. We need 5 more posters later.",
  "Design 3 posters. We already have 5 posters.",
  "Design 3 posters. Design 2 flyers.",
  "Design 3 posters. Could you do 5 posters in total?",
])("does not call this a contradiction: %s", (text) => {
  expect(
    fallback(text).items.some((i) => i.topic.startsWith("Conflicting")),
  ).toBe(false);
});
