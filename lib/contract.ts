import { z } from "zod";

/**
 * The agreement between the engine and the screens.
 * The engine returns a Review. The screens never add facts to it.
 * All positions count characters in `Review.text`, end not included.
 */

export const Label = z.enum(["confirmed", "unclear", "missing"]);

/** One numbered piece of the request: S1, S2, and so on. */
export const Span = z.object({
  id: z.string().regex(/^S\d+$/),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  speaker: z.enum(["client", "builder"]),
});

/** An exact copy of the client's words. `text` must equal `Review.text.slice(start, end)`. */
export const Quote = z.object({
  spanId: z.string(),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  text: z.string().min(1),
});

export const Section = z.enum(["project", "features", "constraints", "dates", "responsibilities", "done"]);

export const BriefItem = z.object({
  id: z.string(),
  section: Section,
  /** Short name of the point, such as "Deadline". Never states a value for an open item. */
  topic: z.string().min(1),
  /** What the client said, in plain words. Only a confirmed item has one. */
  claim: z.string().nullable(),
  label: Label,
  /** Confirmed and unclear items have at least one. Missing items have none. */
  quotes: z.array(Quote),
  /** Second check: do the quotes really support the claim? "weak" needs the user's attention. */
  support: z.enum(["ok", "weak", "unchecked"]),
  /** Floor vs Ceiling. Open items only. Suggestions, never facts. */
  readings: z.object({ floor: z.string(), ceiling: z.string() }).nullable(),
});

/** A word such as "modern" or "ASAP". The user can dismiss it. */
export const VagueWord = z.object({ quote: Quote, itemId: z.string().nullable() });

export const Option = z.object({ id: z.enum(["A", "B", "C", "D"]), text: z.string().min(1) });

/** One decision per question, most important first. The last option is always open ("Something else / not sure"). */
export const Question = z.object({
  id: z.string(),
  itemId: z.string(),
  text: z.string().min(1),
  options: z.array(Option).min(2).max(4),
  /** One short line for the builder: why this comes first. Not sent to the client. */
  why: z.string(),
});

export const Review = z
  .object({
    version: z.literal(1),
    /** Exactly the text the engine read, after any masking. */
    text: z.string().min(1),
    /** "fallback": the model failed and these are standard questions. "sample": written by hand. */
    source: z.enum(["model", "fallback", "sample"]),
    spans: z.array(Span),
    items: z.array(BriefItem),
    vague: z.array(VagueWord),
    questions: z.array(Question).max(5),
  })
  .superRefine((r, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const spans = new Map(r.spans.map((s) => [s.id, s]));
    const items = new Map(r.items.map((i) => [i.id, i]));
    if (spans.size !== r.spans.length) fail("two spans share an id");
    if (items.size !== r.items.length) fail("two items share an id");
    if (new Set(r.questions.map((q) => q.id)).size !== r.questions.length) fail("two questions share an id");

    const checkQuote = (q: z.infer<typeof Quote>, where: string) => {
      const s = spans.get(q.spanId);
      if (r.text.slice(q.start, q.end) !== q.text) fail(`${where}: "${q.text}" is not in the request at that place`);
      if (!s || q.start < s.start || q.end > s.end) fail(`${where}: "${q.text}" is outside ${q.spanId}`);
      else if (s.speaker !== "client") fail(`${where}: "${q.text}" was not said by the client`);
    };
    for (const i of r.items) {
      i.quotes.forEach((q) => checkQuote(q, i.id));
      if (i.label === "confirmed" && (!i.claim || !i.quotes.length)) fail(`${i.id}: confirmed needs a claim and a quote`);
      if (i.label === "confirmed" && i.readings) fail(`${i.id}: confirmed items have no readings`);
      if (i.label !== "confirmed" && i.claim) fail(`${i.id}: an open item cannot state a claim`);
      if (i.label === "unclear" && !i.quotes.length) fail(`${i.id}: unclear needs a quote`);
      if (i.label === "missing" && i.quotes.length) fail(`${i.id}: missing cannot have a quote`);
    }
    for (const v of r.vague) {
      checkQuote(v.quote, "vague");
      if (v.itemId && !items.has(v.itemId)) fail(`vague: no item ${v.itemId}`);
    }
    for (const q of r.questions) {
      const item = items.get(q.itemId);
      if (!item) fail(`${q.id}: no item ${q.itemId}`);
      else if (item.label === "confirmed") fail(`${q.id}: asks about a confirmed item`);
      if (q.options.some((o, n) => o.id !== "ABCD"[n])) fail(`${q.id}: options must run A, B, C`);
    }
  });

/** One answer from the client, kept with the words they were shown. The user approves it before it counts. */
export const Reply = z.object({
  questionId: z.string(),
  optionId: Option.shape.id.nullable(),
  /** The option text the client chose, or their own words for "something else". */
  answer: z.string().min(1),
  /** Exactly what they wrote, such as "1A". */
  replyQuote: z.string().min(1),
});

/** POST /api/review takes ReviewRequest and returns Review, or ApiError with a 4xx or 5xx status. */
export const ReviewRequest = z.object({
  text: z.string().trim().min(1).max(20_000),
  /** In a chat between two or more people, the name the user picked as the client. Must be one of the names in the text. */
  client: z.string().trim().min(1).max(60).optional(),
});
export const ApiError = z.object({ error: z.string() });

export type Label = z.infer<typeof Label>;
export type Section = z.infer<typeof Section>;
export type Span = z.infer<typeof Span>;
export type Quote = z.infer<typeof Quote>;
export type BriefItem = z.infer<typeof BriefItem>;
export type VagueWord = z.infer<typeof VagueWord>;
export type Question = z.infer<typeof Question>;
export type Review = z.infer<typeof Review>;
export type Reply = z.infer<typeof Reply>;
