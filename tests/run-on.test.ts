import { expect, it } from "vitest";
import { split } from "../lib/split";
import { fallback } from "../lib/server/fallback";
import { statements } from "../lib/server/statements";
import { check } from "../lib/server/check";
import { detailsMatch } from "../lib/server/details";
import { kindFor, kindOf, questions } from "../lib/server/rank";

const clinic =
  "ok so basically i want like a small website for my dental clinic four doctors each with a page and people should be able to book on whatsapp no payment stuff and my nephew said an app would be cool but lets see and it has to be live by end of march";
it("reads each as one per person, and nothing more", () => {
  const quote = "four doctors each with a page";
  expect(detailsMatch("Four doctor pages, one per doctor.", quote)).toBe(true);
  expect(detailsMatch("One page for each doctor.", quote)).toBe(true);
  expect(detailsMatch("Two pages per doctor.", quote)).toBe(false);
  expect(detailsMatch("One page.", quote)).toBe(false);
  expect(detailsMatch("One page per doctor.", "four doctors")).toBe(false);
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
const read = (
  text: string,
  facts: [string, string, string][],
  unclear: [string, string][] = [],
) => {
  const chat = split(text);
  let spans = chat.spans;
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
  const cut = statements(text, spans, {
    client: "",
    website: false,
    relevant: [],
    vague: [],
    unclear: unclear.map(([q, d]) => entry(q, d)),
    facts: facts.map(([q, claim, d]) => ({ ...entry(q, d), claim })),
  });
  spans = cut.spans;
  const review = check(text, spans, cut.data, undefined, keys);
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

// The quote never holds the doubt. Code has to find it outside the quote.
it.each([
  [
    "a condition before",
    "we need a flyer for the shop if the price is under 5k we also want a banner for the gate",
    ["a flyer for the shop", "under 5k", "a banner for the gate"],
    "a banner for the gate",
  ],
  [
    "a condition after",
    "we need a flyer for the shop and a banner for the gate if the price is under 5k please use blue",
    ["a flyer for the shop", "a banner for the gate", "under 5k", "use blue"],
    "a banner for the gate",
  ],
  [
    "a condition after, quoted alone",
    "make a flyer for the shop we want a banner if the price is under 5k i want blue colours",
    [
      "make a flyer for the shop",
      "we want a banner",
      "if the price is under 5k",
      "i want blue colours",
    ],
    "we want a banner",
  ],
  [
    "maybe before",
    "make a flyer for the shop maybe a banner too use blue colours",
    ["make a flyer for the shop", "a banner", "use blue colours"],
    "a banner",
  ],
  [
    "maybe after",
    "make a flyer for the shop with a banner maybe use blue colours",
    ["make a flyer for the shop", "a banner", "use blue colours"],
    "a banner",
  ],
  [
    "not sure after",
    "make a flyer for the shop and a banner for the gate not sure about that use blue colours",
    ["make a flyer for the shop", "a banner for the gate", "use blue colours"],
    "a banner for the gate",
  ],
  [
    "another person",
    "make a flyer for the shop my brother said put a banner on the gate use blue colours",
    ["make a flyer for the shop", "a banner on the gate", "use blue colours"],
    "a banner on the gate",
  ],
  [
    "another person, listing",
    "make a flyer for the shop my brother said we should add a banner and a standee use blue colours",
    ["make a flyer for the shop", "a banner", "a standee", "use blue colours"],
    "a standee",
  ],
  [
    "an old plan",
    "make a flyer for the shop earlier we thought of a banner but now it is too late use blue colours",
    ["make a flyer for the shop", "a banner", "use blue colours"],
    "a banner",
  ],
  [
    "a question",
    "make a flyer for the shop can you also do a banner use blue colours",
    ["make a flyer for the shop", "a banner", "use blue colours"],
    "a banner",
  ],
  [
    "a refusal before",
    "make a flyer for the shop do not add a banner use blue colours",
    ["make a flyer for the shop", "a banner", "use blue colours"],
    "a banner",
  ],
  [
    "a refusal, listing",
    "make a flyer for the shop no banner or standee use blue colours",
    ["make a flyer for the shop", "banner", "standee", "use blue colours"],
    "standee",
  ],
  [
    "Hinglish refusal after",
    "dukaan ka flyer banana hai banner nahi chahiye blue color me karna",
    ["dukaan ka flyer banana hai", "banner", "blue color me karna"],
    "banner",
  ],
  [
    "Hinglish doubt after",
    "dukaan ka flyer banana hai banner bhi lagega baad me dekhte hain blue color me karna",
    ["dukaan ka flyer banana hai", "banner bhi lagega", "blue color me karna"],
    "banner bhi lagega",
  ],
  [
    "Hinglish condition",
    "dukaan ka flyer banana hai agar paise bache to banner bhi banana blue color me karna",
    [
      "dukaan ka flyer banana hai",
      "paise bache",
      "banner bhi banana",
      "blue color me karna",
    ],
    "banner bhi banana",
  ],
  [
    "Hinglish other person",
    "dukaan ka flyer banana hai mera bhai bol raha tha banner bhi bana lo blue color me karna",
    ["dukaan ka flyer banana hai", "banner bhi bana lo", "blue color me karna"],
    "banner bhi bana lo",
  ],
  [
    "Hindi doubt",
    "दुकान का पर्चा बनाना है शायद बैनर भी लगेगा नीले रंग में करना",
    ["दुकान का पर्चा बनाना है", "बैनर भी लगेगा", "नीले रंग में करना"],
    "बैनर भी लगेगा",
  ],
  [
    "Hindi condition",
    "दुकान का पर्चा बनाना है अगर पैसे बचे तो बैनर भी बनाना नीले रंग में करना",
    ["दुकान का पर्चा बनाना है", "पैसे बचे", "बैनर भी बनाना", "नीले रंग में करना"],
    "बैनर भी बनाना",
  ],
  [
    "terms in a question",
    "can you make a flyer for the shop with a big photo by friday for 10k please",
    ["make a flyer for the shop", "a big photo", "by friday", "10k"],
    "10k",
  ],
])("keeps %s with its own statement", (_, text, quotes, doubted) => {
  const result = read(
    text,
    quotes.map(
      (q) => [q, `The point is ${q}.`, ""] as [string, string, string],
    ),
  );
  const open = result.items.filter(
    (i) => i.label === "confirmed" && i.claim!.includes(doubted),
  );
  expect(open).toEqual([]);
  // The doubt must not reach everything else.
  expect(confirmed(result).length).toBeGreaterThanOrEqual(
    /^(?:can you|we need)|agar/.test(text) ? 0 : 1,
  );
});
it("leaves an ordinary sentence and a question whole", () => {
  for (const text of [
    "We need a website with booking, and no online payment.",
    "can you make a site with four pages and no blog by friday for 10k?",
  ]) {
    const { spans } = split(text);
    const fact = (quote: string) => ({
      quote,
      spanId: "S1",
      topic: "x",
      decision: "",
      section: "project" as const,
      claim: quote,
    });
    const facts = text.startsWith("We")
      ? [fact("a website"), fact("booking")]
      : [fact("four pages"), fact("10k")];
    expect(
      statements(text, spans, {
        client: "",
        website: false,
        relevant: [],
        vague: [],
        unclear: [],
        facts,
      }).spans,
    ).toEqual(spans);
  }
});
it("does not ask website questions about a poster", () => {
  const item = {
    id: "features",
    section: "features" as const,
    topic: "Features",
    claim: null,
    label: "unclear" as const,
    quotes: [],
    support: "unchecked" as const,
    readings: null,
  };
  for (const key of ["features", "pages", "goal"]) {
    const text = questions(
      [{ ...item, id: key }],
      new Map([[key, key]]),
      "design",
    )[0];
    expect(JSON.stringify(text)).not.toMatch(/site|visitor|landing/i);
  }
  const poster = [
    { decision: "deliverable", claim: "The client wants a gym poster." },
  ];
  expect(
    kindFor("gym poster, no website for now", { website: true, facts: poster }),
  ).toBe("design");
  expect(
    kindFor("site with posters", {
      website: true,
      facts: [
        { decision: "deliverable", claim: "The client needs a website." },
      ],
    }),
  ).toBe("website");
});

it("keeps the new plan and drops the old one in the same sentence", () => {
  const text =
    "At first I thought one email would do but let’s make it a series of three.";
  const claims = (claim: string) =>
    confirmed(read(text, [[text.slice(0, -1), claim, "size"]]));
  expect(claims("The client wants three emails.")).toHaveLength(1);
  expect(claims("The client wants one email.")).toHaveLength(0);
  const stands =
    "earlier we thought of 5 standees but 2 are enough for the hall";
  expect(
    confirmed(read(stands, [[stands, "The client wants 5 standees.", "size"]])),
  ).toEqual([]);
});
