import { type Question } from "./contract";
import { items, questions, type State, type Item } from "./state";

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
export const valueOf = (item: Item) => item.value || "To be confirmed";
export function groups(s: State, checklist = false) {
  const list = items(s);
  const sections = checklist
    ? ["We deliver", "Client provides", "Done when"]
    : Object.values(headings);
  return sections
    .map((title) => ({
      title,
      items: list.filter((i) => {
        if (!checklist) return headings[i.section] === title;
        if (i.section === "responsibilities")
          return title === "Client provides";
        if (i.section === "done") return title === "Done when";
        return title === "We deliver";
      }),
    }))
    .filter((g) => checklist || g.items.length);
}
export function evidenceLines(i: Item) {
  if (i.evidence) {
    const { question, reply } = i.evidence;
    return [
      question.text,
      reply.optionId + ". " + reply.answer,
      "Reply “" + reply.replyQuote + "”",
    ];
  }
  return i.quotes.map((q) => "“" + q.text + "”");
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
          const stamp = i.label === "decision" ? " (Decided by you)" : "";
          const detail =
            i.label === "confirmed" && !checklist
              ? "\n" + evidenceLines(i).join("\n")
              : "";
          return (
            (checklist ? "[ ] " : format === "Markdown" ? "- " : "") +
            i.topic +
            " — " +
            valueOf(i) +
            stamp +
            detail
          );
        }),
      ].join("\n"),
    )
    .join("\n\n");
}
