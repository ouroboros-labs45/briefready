import { z } from "zod";
import {
  Review,
  Label,
  Question,
  Section,
  Quote,
  Reply,
  type BriefItem,
} from "./contract";

const evidence = z.object({ question: Question, reply: Reply });
const edit = z.object({
  id: z.string(),
  topic: z.string().trim().min(1),
  section: Section,
  label: Label.or(z.literal("decision")),
  value: z.string(),
  quotes: z.array(Quote),
  approved: z.boolean(),
  evidence: evidence.optional(),
});
const saved = z.object({
  review: Review,
  edits: z.array(edit),
  deleted: z.array(z.string()),
  dismissed: z.array(z.number().int().nonnegative()),
  questions: z.array(Question).max(5),
});
export type State = z.infer<typeof saved>;
export type Item = z.infer<typeof edit>;

export function start(review: Review): State {
  return {
    review,
    edits: [],
    deleted: [],
    dismissed: [],
    questions: review.questions,
  };
}

export function findQuote(review: Review, text: string) {
  if (!text.trim()) return;
  for (const span of review.spans) {
    if (span.speaker !== "client") continue;
    const start = review.text.indexOf(text, span.start);
    if (start >= 0 && start + text.length <= span.end)
      return { start, end: start + text.length, text, spanId: span.id };
  }
}

export function restore(raw: string | null) {
  try {
    const s = saved.parse(JSON.parse(raw ?? "null"));
    const ids = new Set([...s.review.items, ...s.edits].map((i) => i.id));
    if (
      s.review.text.length > 20000 ||
      s.review.spans.some(
        (p) => p.end > s.review.text.length || p.start >= p.end,
      ) ||
      new Set(s.edits.map((i) => i.id)).size !== s.edits.length
    )
      return;
    if (
      new Set(s.questions.map((q) => q.id)).size !== s.questions.length ||
      s.deleted.some((id) => !ids.has(id)) ||
      s.dismissed.some((n) => n >= s.review.vague.length) ||
      s.questions.some(
        (q) =>
          !ids.has(q.itemId) ||
          !s.review.questions.some(
            (o) => o.id === q.id && o.itemId === q.itemId,
          ) ||
          q.options.some((o, n) => o.id !== "ABCD"[n]),
      )
    )
      return;
    for (const i of s.edits) {
      if (
        i.quotes.some(
          (q) =>
            !s.review.spans.some(
              (p) =>
                p.id === q.spanId &&
                p.speaker === "client" &&
                p.start <= q.start &&
                p.end >= q.end &&
                s.review.text.slice(q.start, q.end) === q.text,
            ),
        )
      )
        return;
      if (
        (i.label === "missing" && i.quotes.length) ||
        (i.label === "decision" && i.quotes.length) ||
        (i.approved && i.label !== "confirmed")
      )
        return;
      if (i.evidence) {
        const { question, reply } = i.evidence;
        const whole =
          reply.optionId === null && reply.answer === reply.replyQuote;
        const parsed = whole
          ? assign(reply.replyQuote, question)
          : parseReply(reply.replyQuote, question);
        if (
          i.label !== "confirmed" ||
          !s.review.questions.some(
            (q) => q.id === question.id && q.itemId === i.id,
          ) ||
          question.itemId !== i.id ||
          question.id !== reply.questionId ||
          !i.approved ||
          i.quotes.length ||
          !parsed ||
          parsed.optionId !== reply.optionId ||
          parsed.answer !== reply.answer ||
          i.value !== reply.answer
        )
          return;
      } else if (i.label === "confirmed" && (!i.quotes.length || !i.value))
        return;
      if (i.label === "decision" && !i.value) return;
      if (i.label === "unclear" && !i.quotes.length) return;
      if ((i.label === "missing" || i.label === "unclear") && i.value) return;
    }
    return s;
  } catch {
    return undefined;
  }
}

function original(i: BriefItem): Item {
  return {
    id: i.id,
    topic: i.topic,
    section: i.section,
    label: i.label,
    value: i.claim ?? "",
    quotes: i.quotes,
    approved: false,
  };
}
export function items(s: State) {
  const map = new Map(s.review.items.map((i) => [i.id, original(i)]));
  for (const i of s.edits) map.set(i.id, i);
  return [...map.values()].filter((i) => !s.deleted.includes(i.id));
}
export function save(s: State, item: Item): State {
  return { ...s, edits: [...s.edits.filter((i) => i.id !== item.id), item] };
}
export function change(
  s: State,
  item: Item,
  label: Item["label"],
  topic: string,
  value: string,
  quote: string,
) {
  const chosen = findQuote(s.review, quote);
  if (quote && !chosen) return;
  if (
    item.evidence &&
    label === "confirmed" &&
    !chosen &&
    value.trim() === item.value &&
    topic.trim()
  )
    return save(s, { ...item, topic: topic.trim() });
  const quotes = chosen ? [chosen] : item.quotes;
  const settled = label === "confirmed" || label === "decision";
  if (!topic.trim() || (settled && !value.trim())) return;
  if (
    label === "confirmed" &&
    !chosen &&
    (item.label !== "confirmed" || !quotes.length)
  )
    return;
  if (label === "unclear" && !quotes.length) return;
  return save(s, {
    ...item,
    topic: topic.trim(),
    label,
    value: settled ? value.trim() : "",
    quotes: label === "missing" || label === "decision" ? [] : quotes,
    approved: false,
    evidence: undefined,
  });
}
export function remove(s: State, id: string) {
  return { ...s, deleted: [...s.deleted, id] };
}
export function questions(s: State) {
  return s.questions.filter((q) => !s.deleted.includes(q.itemId));
}
export function editQuestion(s: State, q: Question) {
  return {
    ...s,
    questions: s.questions.map((old) => (old.id === q.id ? q : old)),
  };
}
export function dismiss(s: State, index: number) {
  return { ...s, dismissed: [...s.dismissed, index] };
}
export function approve(
  s: State,
  item: Item,
  question: Question,
  reply: Reply,
) {
  return save(s, {
    ...item,
    label: "confirmed",
    value: reply.answer,
    approved: true,
    quotes: [],
    evidence: { question, reply },
  });
}
export function weak(s: State, item: Item) {
  return (
    !item.evidence &&
    s.review.items.some((i) => i.id === item.id && i.support === "weak")
  );
}

export function unchecked(s: State) {
  return items(s).filter(
    (item) => item.label === "confirmed" && !item.approved,
  );
}
export function approveAll(s: State) {
  return unchecked(s)
    .filter((i) => !weak(s, i))
    .reduce((next, item) => save(next, { ...item, approved: true }), s);
}

function parseReply(raw: string, question: Question): Reply | undefined {
  const number = raw.match(/^([1-9]\d*)\s*(.*)$/);
  const body = number?.[2].trim() ?? raw;
  const choice = body.match(/^[.)]?\s*([A-D])$/i);
  const option = question.options.find(
    (o) => o.id === choice?.[1].toUpperCase(),
  );
  const last = question.options.at(-1);
  if (choice) {
    if (!option || option === last) return;
    return {
      questionId: question.id,
      optionId: option.id,
      answer: option.text,
      replyQuote: raw,
    };
  }
  const other = body.match(/^[.)]?\s*([A-D])\s*[-–—:]\s*(.+)$/i);
  if (other && other[1].toUpperCase() !== last?.id) return;
  const words =
    other?.[2] ?? (number ? body.match(/^[.)]\s*(.+)$/)?.[1] : body);
  if (!words?.trim() || /^[A-D]$/i.test(words)) return;
  return {
    questionId: question.id,
    optionId: null,
    answer: words,
    replyQuote: raw,
  };
}

export function assign(raw: string, question: Question): Reply | undefined {
  // "2 weeks" starts with a number that is not a question number, so the words are kept whole.
  if (!/^\d/.test(raw)) return parseReply(raw, question);
  return {
    questionId: question.id,
    optionId: null,
    answer: raw,
    replyQuote: raw,
  };
}

export function match(text: string, list: Question[]) {
  const result: { raw: string; question?: Question; reply?: Reply }[] = [];
  for (const part of text.split(
    /[;\n]+|(?<=\d\s*[.)]?\s*[A-D])\s*,|[,\s]+(?=\d+\s*(?:[.)](?!\d)|[A-D](?:[\s,;]|$)))/i,
  )) {
    const raw = part.trim();
    if (!raw) continue;
    const number = raw.match(/^([1-9]\d*)/);
    const question = number && list[Number(number[1]) - 1];
    const reply = question && parseReply(raw, question);
    result.push(question && reply ? { raw, question, reply } : { raw });
  }
  return result;
}
