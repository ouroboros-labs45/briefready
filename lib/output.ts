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
export const clientAnswer = (answer: string) =>
  "Client answered: “" + answer + "”";
export const valueOf = (item: Item) =>
  item.evidence ? clientAnswer(item.value) : item.value || "To be confirmed";
export function groups(s: State, checklist = false) {
  const list = items(s);
  const sections = checklist
    ? ["We deliver", "Who provides what", "Done when"]
    : Object.values(headings);
  return sections
    .map((title) => ({
      title,
      items: list.filter((i) => {
        if (!checklist) return headings[i.section] === title;
        if (i.section === "responsibilities")
          return title === "Who provides what";
        if (i.section === "done") return title === "Done when";
        return title === "We deliver";
      }),
    }))
    .filter((g) => checklist || g.items.length);
}
export function evidenceLines(i: Item) {
  if (i.evidence) {
    const { question, reply } = i.evidence;
    return ["Asked: " + question.text, "Reply: “" + reply.replyQuote + "”"];
  }
  return i.quotes.map(
    (q) => "“" + q.text + "”" + (i.wording ? " (your wording)" : ""),
  );
}
export function source(i: Item) {
  if (i.label === "missing") return "(not mentioned)";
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
          const stamp =
            i.label === "decision"
              ? " (Decided by you)"
              : i.label === "confirmed" && !i.approved
                ? " (please check)"
                : "";
          const detail =
            i.label === "confirmed" && (!checklist || !i.approved || i.wording)
              ? "\n" + evidenceLines(i).join("\n")
              : "";
          const open = i.label === "missing" || i.label === "unclear";
          const origin = open
            ? " " + source(i) + " · " + labels[i.label]
            : checklist && i.approved
              ? " " + source(i)
              : "";
          return (
            (checklist ? "[ ] " : format === "Markdown" ? "- " : "") +
            i.topic +
            (i.topic === i.value && !i.evidence ? "" : " — " + valueOf(i)) +
            origin +
            stamp +
            detail
          );
        }),
      ].join("\n"),
    )
    .join("\n\n");
}
