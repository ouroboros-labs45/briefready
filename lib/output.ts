import { missingMonth } from "./server/dates";
import { attributed, conditional, tentative } from "./server/qualifiers";
import { type Question } from "./contract";
import { items, questions, status, type State, type Item } from "./state";

export const headings = {
  project: "Project",
  features: "Features",
  constraints: "Constraints",
  dates: "Dates",
  responsibilities: "Responsibilities",
  done: "Done when",
};
export const labels = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
  decision: "Decided by you",
};
export const clientAnswer = (answer: string) =>
  "Client answered: “" + answer + "”";
export function openConflict(item: Item) {
  return item.id === "conflict" && item.label === "unclear";
}
/** Explain the visible evidence without changing the label or the saved draft. */
export function unclearReason(item: Item) {
  if (item.label !== "unclear") return;
  const words = item.quotes.map((q) => q.text);
  if (openConflict(item)) return "The work may not fit this limit.";
  if (item.topic.startsWith("Conflicting ") && words.length > 1)
    return "The message gives different answers.";
  if (words.some((text) => attributed.test(text)))
    return "Someone else suggested this.";
  if (item.section === "dates" && words.some(missingMonth))
    return "The day is given without a month.";
  if (words.some((text) => conditional.test(text)))
    return "This depends on a condition.";
  if (words.some((text) => text.includes("?")))
    return "The client asked a question.";
  if (words.some((text) => tentative.test(text)))
    return "The client is still considering this.";
  if (words.some((text) => /\b(?:or|ya)\b| या /iu.test(text)))
    return "The client mentions alternatives.";
  if (
    words.every((text) =>
      /^(?:quickly|asap|jaldi|soon|urgent|जल्दी)$/iu.test(text),
    )
  )
    return "These words give no date.";
  if (
    words.every((text) =>
      /^(?:modern|simple|premium|professional|clean|stylish|sleek|classy|सुंदर)$/iu.test(
        text,
      ),
    )
  )
    return "These words could describe different styles.";
  return "The wording leaves the decision open.";
}

export function itemLabel(item: Item) {
  return openConflict(item) ? "To settle" : labels[item.label];
}
export function valueOf(item: Item) {
  if (openConflict(item)) return "Agree what comes first";
  if (!item.evidence) return item.value || "To be confirmed";
  // "This month" means little without "by the 16th", so keep both.
  const first = item.quotes.map((q) => "“" + q.text + "”").join(", ");
  return (first && "Client wrote: " + first + " · ") + clientAnswer(item.value);
}
/** Use the order of the questions, then remaining open points in the brief.
 * A removed question does not settle the point it referred to. */
/** What changes the price most: the work, the money, who makes the content, the date. */
function priceOrder(i: Item) {
  if (/^(?:Work and|Conflicting) /.test(i.topic)) return 0;
  if (i.topic === "Deliverable") return 1;
  if (i.section === "features" && i.topic !== "Not included") return 1;
  if (i.topic === "Budget") return 2;
  if (i.section === "responsibilities" && i.topic !== "Approval") return 3;
  return i.section === "dates" ? 4 : 5;
}
export function beforeQuote(s: State) {
  const open = items(s).filter(
    (i) => i.label === "missing" || i.label === "unclear",
  );
  const ordered = s.questions.map((q) =>
    open.find((item) => item.id === q.itemId),
  );
  const topics = new Set<string>();
  const all = [...ordered, ...open].filter((i) => i !== undefined);
  for (const item of all.sort((a, b) => priceOrder(a) - priceOrder(b))) {
    topics.add(item.topic);
    if (topics.size === 3) break;
  }
  return [...topics];
}

export function groups(s: State, checklist = false) {
  const list = items(s);
  const sections = checklist
    ? [
        "We deliver",
        "Client provides",
        "Who provides what",
        "Limits and dates",
        "Not included",
        "Done when",
      ]
    : Object.values(headings);
  return sections
    .map((title) => ({
      title,
      items: list.filter((i) =>
        checklist ? checklistGroup(i) === title : headings[i.section] === title,
      ),
    }))
    .filter(
      (g) => g.items.length || (checklist && g.title !== "Who provides what"),
    );
}
function checklistGroup(i: Item) {
  if (openConflict(i)) return "Limits and dates";
  if (i.evidence && i.value === "Leave it out") return "Not included";
  // A quote can hold more than its point, so read it only while the point is open.
  // A feature that lets people cancel is work to deliver, not cancelled work.
  const text = (
    i.topic +
    " " +
    (i.value || i.quotes.map((q) => q.text).join(" "))
  ).replace(
    /\b(?:no|not) (?:more|less|later|earlier) than\b|\bno (?:problem|worries|issues?)\b|\b(?:can|may|able to|option to|users?|customers?|visitors?|members?|guests?)\b[^.;]{0,30}\bcancel\w*|\bcancell?ed (?:orders?|bookings?|tickets?|classes|events?|page|list)\b|\bdropped (?:at|off|in|on)\b/gi,
    "",
  );
  if (
    /\b(?:no|cancel(?:l?ed)?|dropped|exclude[ds]?|without|avoid|[a-z]+n['’]t|not included|not needed|not required|out of scope|do not|skip|nahi|nahin|nhi|nai)\b|नहीं/i.test(
      text,
    )
  )
    return "Not included";
  if (
    i.section === "dates" ||
    i.section === "constraints" ||
    /\b(?:deadline|date|timeline|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:days?|weeks?|months?)|friday)\b/i.test(
      text,
    )
  )
    return "Limits and dates";
  if (i.section === "responsibilities")
    return /^the client\b/i.test(i.value)
      ? "Client provides"
      : "Who provides what";
  if (i.section === "done") return "Done when";
  return "We deliver";
}
export function suggestionLabel(source: State["review"]["source"]) {
  return source === "model"
    ? "AI suggestions"
    : source === "sample"
      ? "Example suggestions"
      : "Common options";
}
export function evidenceLines(i: Item) {
  if (i.evidence) {
    const { question, reply } = i.evidence;
    return [
      "Asked: " + question.text,
      "Reply: “" + reply.replyQuote + "”",
      ...(i.evidence.reassigned ? ["Matched by you"] : []),
    ];
  }
  return i.quotes.map(
    (q) => "“" + q.text + "”" + (i.wording ? " (your wording)" : ""),
  );
}
export function source(i: Item, fallback = false) {
  if (i.label === "missing")
    return fallback ? "(Check manually)" : "(not mentioned)";
  if (i.label === "unclear")
    return (
      "(client said " + i.quotes.map((q) => '"' + q.text + '"').join(", ") + ")"
    );
  if (i.label !== "confirmed") return "";
  if (i.evidence) return "client’s reply";
  return (
    [...new Set(i.quotes.map((q) => "[" + q.spanId + "]"))].join(" ") +
    (i.wording ? " (your wording)" : "")
  );
}
export function questionLines(q: Question, index: number) {
  return [
    index + 1 + ". " + q.text,
    ...q.options.map((o) => o.id + ". " + o.text),
  ];
}
export const formats = ["Markdown", "WhatsApp", "Email"] as const;
export function copy(s: State, tab: string, format: (typeof formats)[number]) {
  const heading = (title: string) =>
    format === "Markdown"
      ? "## " + title
      : format === "WhatsApp"
        ? "*" + title + "*"
        : title;
  if (tab === "Questions")
    return questions(s)
      .map((q, n) => {
        const [title, ...options] = questionLines(q, n);
        const line =
          format === "Markdown"
            ? "**" + title + "**"
            : format === "WhatsApp"
              ? "*" + title + "*"
              : title;
        return [line, ...options].join("\n");
      })
      .join("\n\n");
  const checklist = tab === "Checklist";
  return groups(s, checklist)
    .map((g) =>
      [
        heading(g.title),
        ...g.items.map((i) => {
          const effective = status(s, i);
          const stamp =
            i.label === "decision"
              ? " (Decided by you)"
              : effective.pending
                ? " (not approved yet)"
                : "";
          const detail =
            effective.label === "confirmed" &&
            (!checklist || !effective.approved || i.wording || i.evidence)
              ? "\n" + evidenceLines(i).join("\n")
              : "";
          const open = i.label === "missing" || i.label === "unclear";
          const origin = open
            ? " " +
              source(i, s.review.source === "fallback") +
              " · " +
              itemLabel(i)
            : checklist && effective.approved
              ? " " + source(i)
              : "";
          return (
            (checklist ? "[ ] " : format === "Markdown" ? "- " : "") +
            i.topic +
            (effective.pending
              ? ": To be confirmed"
              : i.topic === i.value && !i.evidence
                ? ""
                : ": " + valueOf(i)) +
            (i.manual ? " (Added by you)" : "") +
            origin +
            stamp +
            detail
          );
        }),
      ].join("\n"),
    )
    .join("\n\n");
}

type Revision = NonNullable<State["history"]>[number];
export function earlierEvidence(change: Revision) {
  const prior = change.before;
  if (!prior) return [];
  if (prior.evidence)
    return [
      "Asked: " + prior.evidence.question.text,
      "Reply: “" + prior.evidence.reply.replyQuote + "”",
      ...(prior.evidence.reassigned ? ["Matched by you"] : []),
    ];
  if (prior.label === "decision") return ["Decided by you"];
  return prior.quotes.map((q) => "[" + q.spanId + "] “" + q.text + "”");
}
export function previousValue(change: Revision) {
  return change.before?.label === "confirmed" && !change.before.approved
    ? "To be confirmed (not approved yet)"
    : change.previous;
}
export function roundName(round: number) {
  return round ? "Round " + round : "Before copying";
}
export function copyChanges(changes: Revision[]) {
  return changes
    .map((c) =>
      [
        roundName(c.round) + " · " + c.question.text,
        "Before: " + previousValue(c),
        ...earlierEvidence(c),
        "Now: " + clientAnswer(c.reply.answer),
        "Reply: “" + c.reply.replyQuote + "”",
        ...(c.reassigned ? ["Matched by you"] : []),
      ].join("\n"),
    )
    .join("\n\n");
}
