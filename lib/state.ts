import { stamp } from "./split";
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

const evidence = z.object({
  question: Question,
  reply: Reply,
  reassigned: z.boolean().optional(),
});
const edit = z.object({
  id: z.string(),
  topic: z.string().trim().min(1),
  section: Section,
  label: Label.or(z.literal("decision")),
  value: z.string(),
  quotes: z.array(Quote),
  approved: z.boolean(),
  evidence: evidence.optional(),
  wording: z.boolean().optional(),
  manual: z.boolean().optional(),
});
const round = z.object({
  date: z.iso.date(),
  questions: z.array(Question).max(5),
});
const revision = evidence.extend({
  round: z.number().int().nonnegative(),
  previous: z.string(),
  // Old drafts only stored the value. Never infer an earlier quote from the current item.
  before: edit
    .pick({ quotes: true, label: true, approved: true, evidence: true })
    .optional(),
});
const saved = z.object({
  review: Review,
  edits: z.array(edit),
  deleted: z.array(z.string()),
  dismissed: z.array(z.number().int().nonnegative()),
  questions: z.array(Question).max(5),
  snapshot: z.array(Question).max(5).optional(),
  replyDraft: z.string().optional(),
  draftQuestions: z.array(Question).max(5).optional(),
  rounds: z.array(round).optional(),
  history: z.array(revision).optional(),
  replyRound: z.number().int().nonnegative().optional(),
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
    if (s.replyRound !== undefined && s.replyRound > (s.rounds?.length ?? 0))
      return;
    if (
      s.rounds &&
      JSON.stringify(s.rounds.at(-1)?.questions) !== JSON.stringify(s.snapshot)
    )
      return;
    for (const list of [
      s.questions,
      s.snapshot ?? [],
      s.draftQuestions ?? [],
      ...(s.rounds?.map((r) => r.questions) ?? []),
    ]) {
      if (
        new Set(list.map((q) => q.id)).size !== list.length ||
        s.deleted.some((id) => !ids.has(id)) ||
        s.dismissed.some((n) => n >= s.review.vague.length) ||
        list.some(
          (q) =>
            !ids.has(q.itemId) ||
            !s.review.questions.some(
              (o) => o.id === q.id && o.itemId === q.itemId,
            ) ||
            q.options.some((o, n) => o.id !== "ABCD"[n]),
        )
      )
        return;
    }
    function quoteMatches(q: z.infer<typeof Quote>) {
      return s.review.spans.some(
        (p) =>
          p.id === q.spanId &&
          p.speaker === "client" &&
          p.start <= q.start &&
          p.end >= q.end &&
          s.review.text.slice(q.start, q.end) === q.text,
      );
    }
    for (const change of s.history ?? []) {
      const { question, reply, round } = change;
      if (
        !s.review.questions.some(
          (q) => q.id === question.id && q.itemId === question.itemId,
        )
      )
        return;
      if (
        round &&
        !s.rounds?.[round - 1]?.questions.some(
          (q) => JSON.stringify(q) === JSON.stringify(question),
        )
      )
        return;
      if (!validReply(question, reply)) return;
      const prior = change.before?.evidence;
      if (change.before?.quotes.some((q) => !quoteMatches(q))) return;
      if (
        prior &&
        (prior.question.itemId !== question.itemId ||
          prior.reply.answer !== change.previous ||
          !validReply(prior.question, prior.reply))
      )
        return;
    }
    for (const i of s.edits) {
      if (i.manual && !manualValid(s, i)) return;
      if (
        i.label === "confirmed" &&
        !i.evidence &&
        !i.manual &&
        status(s, i).changed &&
        !i.wording
      ) {
        i.wording = true;
        i.approved = false;
      }
      if (i.quotes.some((q) => !quoteMatches(q))) return;
      if (
        (i.label === "missing" && i.quotes.length) ||
        (i.label === "decision" && i.quotes.length) ||
        (i.approved && i.label !== "confirmed")
      )
        return;
      if (i.evidence) {
        const { question, reply } = i.evidence;
        if (
          i.label !== "confirmed" ||
          !s.review.questions.some(
            (q) => q.id === question.id && q.itemId === i.id,
          ) ||
          question.itemId !== i.id ||
          question.id !== reply.questionId ||
          !i.approved ||
          !validReply(question, reply) ||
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

const typedAnswer = /^([1-9]\d*)\.\s+(\S.*)$/;
const unsureAnswer =
  /^(?:not sure|unsure|maybe|no idea|pata nahi|पता नहीं|something else)[.!? ]*$/i;

function validReply(question: Question, reply: Reply) {
  // Client links distinguish "1. A" (literal text) from "1A" (a choice).
  // Keep the numbered line as evidence, including when the words look like another code.
  if (
    reply.optionId === null &&
    typedAnswer.exec(reply.replyQuote)?.[2] === reply.answer &&
    !unsureAnswer.test(reply.answer)
  )
    return reply.questionId === question.id;
  const parsed =
    reply.optionId === null && reply.answer === reply.replyQuote
      ? assign(reply.replyQuote, question)
      : parseReply(reply.replyQuote, question);
  return (
    parsed?.answer === reply.answer &&
    parsed.optionId === reply.optionId &&
    reply.questionId === question.id
  );
}
function manualValid(s: State, item: Item) {
  const quote = item.quotes[0];
  return (
    item.label === "confirmed" &&
    item.approved &&
    !item.evidence &&
    item.quotes.length === 1 &&
    item.value === quote.text &&
    s.review.spans.some(
      (p) =>
        p.speaker === "client" &&
        p.id === quote.spanId &&
        p.start === quote.start &&
        p.end === quote.end,
    )
  );
}
export function addSentence(s: State, spanId: string, id: string) {
  const span = s.review.spans.find(
    (p) => p.id === spanId && p.speaker === "client",
  );
  if (
    !span ||
    items(s).some(
      (i) => i.id === id || (i.manual && i.quotes[0].spanId === spanId),
    )
  )
    return;
  const text = s.review.text.slice(span.start, span.end);
  return save(s, {
    id,
    section: "project",
    topic: "Client sentence " + spanId,
    value: text,
    label: "confirmed",
    approved: true,
    manual: true,
    quotes: [{ spanId, start: span.start, end: span.end, text }],
  });
}
export function status(s: State, item: Item) {
  const original = s.review.items.find((i) => i.id === item.id);
  const candidate = item.label === "confirmed";
  const changed =
    candidate &&
    !item.evidence &&
    !item.manual &&
    (original?.claim !== item.value ||
      original.topic !== item.topic ||
      JSON.stringify(original.quotes) !== JSON.stringify(item.quotes));
  const check =
    candidate && !item.evidence && !item.manual && original?.support !== "ok";
  const pending = candidate && !item.approved;
  return {
    label: item.label,
    changed,
    check,
    pending,
    approved: candidate && item.approved,
    bulk: pending && !check && !changed && !item.wording,
  };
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
    (item.label !== "confirmed" || item.evidence || !quotes.length)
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
    manual: undefined,
    wording:
      label === "confirmed" &&
      (item.wording ||
        item.value !== value.trim() ||
        item.topic !== topic.trim() ||
        !!chosen),
  });
}
export function remove(s: State, id: string) {
  return { ...s, deleted: [...s.deleted, id] };
}
export function questions(s: State) {
  const open = items(s).filter(
    (i) => !status(s, i).approved && i.label !== "decision",
  );
  return s.questions.filter((q) => open.some((i) => i.id === q.itemId));
}
export function approvedReply(s: State, question: Question, reply: Reply) {
  const evidence = items(s).find((i) => i.id === question.itemId)?.evidence;
  return (
    evidence?.question.id === question.id &&
    evidence.question.text === question.text &&
    evidence.reply.replyQuote === reply.replyQuote &&
    evidence.reply.answer === reply.answer
  );
}

export function copied(
  s: State,
  date = new Date().toLocaleDateString("sv-SE"),
  snapshot = questions(s),
): State {
  if (s.snapshot && JSON.stringify(s.snapshot) === JSON.stringify(snapshot))
    return s;
  const rounds = [
    ...(s.rounds ?? (s.snapshot ? [{ date, questions: s.snapshot }] : [])),
    { date, questions: snapshot },
  ];
  const answers = draftMatches(s);
  const finished =
    answers.length > 0 &&
    answers.every(
      ({ question, reply }) =>
        question && reply && approvedReply(s, question, reply),
    );
  const keep = s.replyDraft && !finished;
  // A pasted future round may have just become available for the first time.
  const newlyAvailable = replyRound(s.replyDraft ?? "") === rounds.length;
  return {
    ...s,
    snapshot,
    rounds,
    replyDraft: finished ? "" : s.replyDraft,
    draftQuestions:
      keep && !newlyAvailable && !selectedRound(s)
        ? sentQuestions(s)
        : undefined,
    replyRound: keep && !newlyAvailable ? selectedRound(s) : rounds.length,
  };
}
export function selectedRound(s: State) {
  return s.replyRound ?? s.rounds?.length ?? 0;
}
/** `replaced`: the whole draft was selected and written over. */
export function draftReply(s: State, text: string, replaced = false): State {
  const asked = replyRound(text);
  // A reply that names its round selects that round, if the brief has it.
  if (asked !== undefined && roundExists(s, asked))
    return {
      ...s,
      replyDraft: text,
      draftQuestions: undefined,
      replyRound: asked,
    };
  const old = s.replyDraft?.trim();
  if (replaced && old && s.rounds && !text.includes(old))
    return {
      ...s,
      replyDraft: text,
      draftQuestions: undefined,
      replyRound: s.rounds.length,
    };
  return {
    ...s,
    replyDraft: text,
    draftQuestions: text && !selectedRound(s) ? sentQuestions(s) : undefined,
    replyRound: text ? selectedRound(s) : s.rounds?.length,
  };
}
export function sentQuestions(s: State) {
  const n = selectedRound(s);
  return n
    ? s.rounds![n - 1].questions
    : (s.draftQuestions ??
        (s.snapshot && !s.rounds ? s.snapshot : questions(s)));
}
export function draftMatches(s: State) {
  const asked = replyRound(s.replyDraft ?? "");
  // A round that does not exist matches nothing. Never fall back to the newest round.
  if (asked !== undefined && !roundExists(s, asked)) return [];
  const sent = sentQuestions(s);
  const answers = match(s.replyDraft ?? "", sent);
  // Manual assignments have no question number. Only recover an unambiguous
  // approval made against this same round and question.
  return answers.map((answer) => {
    if (
      answer.note ||
      answers.some((other) => other !== answer && other.raw === answer.raw)
    )
      return answer;
    const approved = s.history?.filter(
      ({ round, question, reply }) =>
        round === selectedRound(s) &&
        reply.replyQuote === answer.raw &&
        sent.some((q) => JSON.stringify(q) === JSON.stringify(question)) &&
        approvedReply(s, question, reply),
    );
    if (approved?.length !== 1 || (answer.reply && !approved[0].reassigned))
      return answer;
    const { question, reply } = approved[0];
    return { ...answer, question, reply };
  });
}
export function changed(s: State) {
  return (
    !!s.snapshot && JSON.stringify(s.snapshot) !== JSON.stringify(questions(s))
  );
}
export function restoreItem(s: State, id: string) {
  return { ...s, deleted: s.deleted.filter((d) => d !== id) };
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
  round = selectedRound(s),
  reassigned = false,
) {
  if (
    !validReply(question, reply) ||
    question.itemId !== item.id ||
    (round &&
      !s.rounds?.[round - 1]?.questions.some(
        (q) => JSON.stringify(q) === JSON.stringify(question),
      ))
  )
    return s;
  const history = [
    ...(s.history ?? []),
    {
      question,
      reply,
      round,
      previous: item.value || "To be confirmed",
      before: {
        quotes: item.quotes,
        label: item.label,
        approved: item.approved,
        evidence: item.evidence,
      },
      ...(reassigned ? { reassigned: true } : {}),
    },
  ];
  return save(
    {
      ...s,
      history,
      draftQuestions:
        !round && s.replyDraft ? sentQuestions(s) : s.draftQuestions,
    },
    {
      ...item,
      label: "confirmed",
      value: reply.answer,
      approved: true,
      // The answer completes an open point, so its first words stay beside it.
      quotes: item.label === "unclear" || item.evidence ? item.quotes : [],
      evidence: {
        question,
        reply,
        ...(reassigned ? { reassigned: true } : {}),
      },
      wording: false,
      manual: undefined,
    },
  );
}
export function weak(s: State, item: Item) {
  return status(s, item).check;
}

export function unchecked(s: State) {
  return items(s).filter((item) => status(s, item).pending);
}
export function approveAll(s: State) {
  return unchecked(s)
    .filter((i) => status(s, i).bulk)
    .reduce((next, item) => save(next, { ...item, approved: true }), s);
}

const numbered = /^Q?\s*([1-9]\d*)\s*(.*)$/i;
const choice = /^[.)\-:–—]?\s*(?:option\s+)?([A-D])$/i;
const optionStart = /^[.)\-:–—]?\s*(?:option\s+)?[A-D](?:\b|$)/i;

// A bare number can be a quantity or date. Only infer an unpunctuated
// question number when a clear deadline follows it.
const deadlineReply =
  /^Q?\s*([1-9]\d*)\s+(by\s+(?:today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b.*)$/i;

function asksDeadline(question: Question) {
  return (
    question.itemId === "deadline" &&
    /\b(?:when|deadline|date|due|timeline|delivery|time|how soon)\b/i.test(
      question.text,
    ) &&
    !/\b(?:how many|how much|quantity|number of|pieces|copies|pages)\b/i.test(
      question.text,
    )
  );
}

function parseReply(
  raw: string,
  question: Question,
  uniqueDeadline = true,
): Reply | undefined {
  const number = raw.match(numbered);
  const body = number?.[2] ?? raw;
  const letter = body.match(choice)?.[1].toUpperCase();
  const option = question.options.find((o) => o.id === letter);
  const last = question.options.at(-1);
  if (letter) {
    if (!option || option === last) return;
    return {
      questionId: question.id,
      optionId: option.id,
      answer: option.text,
      replyQuote: raw,
    };
  }
  const other = body.match(
    /^[.)\-:–—]?\s*(?:option\s+)?([A-D])\s*[-–—:]\s*(.+)$/i,
  );
  if (other && other[1].toUpperCase() !== last?.id) return;
  if (!other && optionStart.test(body)) return;
  const words =
    other?.[2] ??
    raw.match(
      /^Q?\s*[1-9]\d*\s+((?:haan|han|हाँ|हां|yes|no|nahi|nahin|नहीं)[.!]?)$/i,
    )?.[1] ??
    (/^q/i.test(raw) || (uniqueDeadline && asksDeadline(question))
      ? deadlineReply.exec(raw)?.[2]
      : undefined) ??
    (number ? body.match(/^[.)\:]\s*(.+)$/)?.[1] : body);
  if (!words?.trim() || unsureAnswer.test(words)) return;
  return {
    questionId: question.id,
    optionId: null,
    answer: words,
    replyQuote: raw,
  };
}

export function assign(
  raw: string,
  question: Question,
  position?: number,
): Reply | undefined {
  const number = raw.match(numbered);
  if (!number) return parseReply(raw, question);
  if (
    /^q/i.test(raw) ||
    /^[a-z]\b/i.test(number[2]) ||
    optionStart.test(number[2]) ||
    /^[.):\-–—]/.test(number[2])
  )
    return;
  const deadline = deadlineReply.exec(raw);
  return {
    questionId: question.id,
    optionId: null,
    answer:
      deadline && asksDeadline(question) && Number(deadline[1]) === position
        ? deadline[2]
        : raw,
    replyQuote: raw,
  };
}

// An explicit correction can read a code against another copied question.
// Never rewrite the original code, or discard a possible quantity.
export function reassign(raw: string, question: Question, position: number) {
  return assign(raw, question, position) ?? parseReply(raw, question);
}

/** The round a reply says it answers: its first line is "Round N", optionally with a chat timestamp. */
export function replyRound(text: string) {
  const first = text
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .find(Boolean);
  // WhatsApp exports can use brackets or a date followed by a dash.
  // Ignore direction marks only while identifying the header, never in evidence.
  const header = first?.replace(/[\u200e\u200f\u061c]/gu, "").trim();
  if (!header) return;
  const body = stamp.test(header)
    ? header.replace(stamp, "").replace(/^[^:]{1,80}:\s*/, "")
    : header;
  const found = body.match(
    /^(?:\[[^\]\n]{1,40}\]\s*[^:\n]{1,60}:\s*)?Round\s+(\d+)$/i,
  );
  return found ? Number(found[1]) : undefined;
}
export function roundExists(s: State, round: number) {
  return round >= 1 && round <= (s.rounds?.length ?? 0);
}
type Matched = {
  raw: string;
  question?: Question;
  reply?: Reply;
  unclear?: boolean;
  /** Plain words for why a line is not matched, when that is not obvious. */
  note?: string;
};
/**
 * A reply that starts with "Round N" is read one answer per line, word for word.
 * No splitting on commas, semicolons or "and".
 */
function matchByLine(text: string, list: Question[]) {
  const lines = text
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(1);
  // One reply, one round. From a second round line on, nothing can be matched.
  const second = lines.findIndex((line) => replyRound(line) !== undefined);
  const stray = (raw: string, index: number): Matched => {
    const round = replyRound(raw);
    return {
      raw,
      unclear: true,
      note:
        index === second && round !== undefined
          ? `Paste round ${round} on its own`
          : `Part of another round. Paste it on its own`,
    };
  };
  return lines.map((raw, index): Matched => {
    if (second !== -1 && index >= second) return stray(raw, index);
    const code = raw.match(/^([1-9]\d*)\s*[.)]?\s*(?:option\s+)?[A-D]$/i);
    const typed = raw.match(typedAnswer);
    const number = Number((code ?? typed)?.[1]);
    const question = number ? list[number - 1] : undefined;
    if (!question) return { raw, unclear: true };
    if (code && !typed) {
      const reply = parseReply(raw, question, false);
      return reply ? { raw, question, reply } : { raw, unclear: true };
    }
    if (!typed) return { raw, unclear: true };
    const answer = typed[2].trim();
    if (unsureAnswer.test(answer)) return { raw, unclear: true };
    return {
      raw,
      question,
      reply: {
        questionId: question.id,
        optionId: null,
        answer,
        replyQuote: raw,
      },
    };
  });
}

export function match(text: string, list: Question[]) {
  if (replyRound(text) !== undefined) return matchByLine(text, list);
  // A greeting, chat preamble or separate reply before a header would make
  // the legacy parser split typed lines and apply them to the selected round.
  for (const line of text.split(/[\r\n]/)) {
    const round = replyRound(line);
    if (round !== undefined)
      return [
        { raw: text, unclear: true, note: `Paste round ${round} on its own` },
      ];
  }
  const result: Matched[] = [];
  const uniqueDeadline = list.filter(asksDeadline).length === 1;
  const parts = text.split(
    /[\n;]+|,\s*(?=Q?\s*\d+\s*(?:[.)](?!\d)|[:\-–—]|(?:option\s+)?[A-D]\b|(?:haan|han|हाँ|हां|yes|no|nahi|nahin|नहीं)[.!]?(?=\s*(?:[,;\n]|$))|by\s+(?:today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b))/i,
  );
  for (const part of parts) {
    let raw = part.trim();
    while (raw) {
      const first = raw.match(
        /^(Q?\s*\d+\s*[.)\-:–—]?\s*(?:option\s+)?[A-D])(?:\s*,\s*|(?:\s*(?:&|\band\b|\baur\b)\s*|\s+)(?=Q?\s*\d+\s*(?:[.)](?!\d)|[:\-–—]|(?:option\s+)?[A-D]\b|(?:haan|han|हाँ|हां|yes|no|nahi|nahin|नहीं)[.!]?(?=\s*(?:[,;\n]|$))|by\s+(?:today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b)))/i,
      );
      const chunk = first?.[1] ?? raw;
      const number = chunk.match(numbered);
      const question = number && list[Number(number[1]) - 1];
      const reply = question && parseReply(chunk, question, uniqueDeadline);
      const unclear =
        !!number && optionStart.test(number[2]) && !choice.test(number[2]);
      result.push(
        question && reply
          ? { raw: chunk, question, reply }
          : { raw: chunk, unclear },
      );
      raw = first ? raw.slice(first[0].length).trim() : "";
    }
  }
  return result;
}
