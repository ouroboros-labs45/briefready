import type { BriefItem, Question, Section } from "../contract";

// Rough counts of dependent decisions and relative effort (1–3).
// Ties retain table order. Each question asks for one decision.
type Decision = [
  Section,
  string,
  number,
  number,
  string,
  string,
  string,
  string,
];
export const table: Record<string, Decision> = {
  goal: [
    "project",
    "Main goal",
    5,
    3,
    "What should visitors do first?",
    "Find information",
    "Contact us",
    "The goal guides pages, features and copy.",
  ],
  deliverable: [
    "project",
    "Deliverable",
    5,
    3,
    "What should I deliver?",
    "A draft",
    "A finished version",
    "The output determines the work.",
  ],
  features: [
    "features",
    "Features",
    4,
    3,
    "What should the site let visitors do?",
    "Browse information",
    "Submit a request",
    "Interactive features affect development time.",
  ],
  size: [
    "features",
    "Size or quantity",
    4,
    3,
    "How much work do you need?",
    "One item",
    "A set of items",
    "Quantity drives the workload.",
  ],
  pages: [
    "features",
    "Pages",
    3,
    3,
    "Which pages do you need?",
    "One landing page",
    "Separate pages for each service",
    "Each page needs layout and content.",
  ],
  deadline: [
    "dates",
    "Deadline",
    4,
    2,
    "When do you need the work?",
    "A fixed date, which I’ll share",
    "A flexible date",
    "Timing affects the work we can fit in.",
  ],
  content: [
    "responsibilities",
    "Content and who provides it",
    3,
    2,
    "Who will prepare the content?",
    "I will supply it",
    "I need your help",
    "Content affects writing and scheduling.",
  ],
  budget: [
    "constraints",
    "Budget",
    3,
    2,
    "How would you like to set the budget?",
    "I’ll share a limit",
    "I’d like an estimate first",
    "Budget guides the scope.",
  ],
  style: [
    "constraints",
    "Visual style or reference",
    2,
    2,
    "What style do you prefer?",
    "Clean and minimal",
    "Bold and colourful",
    "Style guides design choices.",
  ],
  languages: [
    "constraints",
    "Languages",
    2,
    2,
    "Which languages should we use?",
    "One language",
    "Multiple languages",
    "Translations add work.",
  ],
  hosting: [
    "responsibilities",
    "Domain and hosting",
    2,
    2,
    "Who will arrange domain and hosting?",
    "I will",
    "I need your help",
    "Hosting affects launch work.",
  ],
  approval: [
    "responsibilities",
    "Approval",
    2,
    1,
    "Who will approve the work?",
    "I will",
    "A team will",
    "Approval affects sign-off.",
  ],
  rounds: [
    "constraints",
    "Review rounds",
    1,
    2,
    "How many rounds of feedback do you want?",
    "One round",
    "Several rounds",
    "Feedback takes time.",
  ],
  done: [
    "done",
    "What counts as done",
    2,
    1,
    "What counts as finished?",
    "Delivery for review",
    "Final approval",
    "This defines handover.",
  ],
};
export const website = [
  "goal",
  "pages",
  "features",
  "content",
  "deadline",
  "budget",
  "style",
  "languages",
  "hosting",
  "approval",
  "rounds",
  "done",
];
export const general = [
  "deliverable",
  "size",
  "content",
  "deadline",
  "budget",
  "approval",
  "done",
];
export function rank(items: BriefItem[]) {
  const score = (item: BriefItem) =>
    table[item.id] ? table[item.id][2] * table[item.id][3] : 1;
  return items
    .filter((i) => i.label !== "confirmed")
    .sort((a, b) => score(b) - score(a))
    .slice(0, 5);
}
export function questions(
  items: BriefItem[],
  drafts: Map<string, { question: string; choices: string[] }> = new Map(),
): Question[] {
  return rank(items).map((item, index) => {
    const row = table[item.id];
    const draft = drafts.get(item.id);
    const text =
      draft?.question ?? row?.[4] ?? "What do you need for " + item.topic + "?";
    const choices =
      draft?.choices ??
      (row ? [row[5], row[6]] : ["Keep it basic", "Discuss the details"]);
    return {
      id: "q" + (index + 1),
      itemId: item.id,
      text,
      why: row?.[7] ?? "This affects the scope of work.",
      options: [...choices, "Something else / not sure"].map((text, i) => ({
        id: "ABCD"[i] as "A" | "B" | "C" | "D",
        text,
      })),
    };
  });
}
