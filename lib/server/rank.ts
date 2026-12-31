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
    "Which tools should the site include?",
    "Static content only",
    "An interactive form",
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
  handoff: [
    "done",
    "Design files",
    4,
    3,
    "Which files do you need?",
    "Final files only",
    "Final files and editable sources",
    "Editable files affect handover.",
  ],
  attendance: [
    "features",
    "Event attendance",
    5,
    3,
    "How should attendance work?",
    "RSVP list",
    "RSVP list and attendance check-in",
    "Check-in changes the event workflow.",
  ],
  copy: [
    "responsibilities",
    "Who supplies text and photos",
    3,
    2,
    "Who will supply the text and photos?",
    "I will supply them",
    "I need help preparing them",
    "The remaining material affects scheduling.",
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
    3,
    3,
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
export const baselines = {
  website: ["goal", "pages", "features", "content", "deadline", "done"],
  design: [
    "deliverable",
    "size",
    "style",
    "handoff",
    "content",
    "deadline",
    "done",
  ],
  campus: ["attendance", "goal", "features", "content", "deadline", "done"],
  general: [
    "deliverable",
    "size",
    "content",
    "deadline",
    "budget",
    "approval",
    "done",
  ],
};
export type Kind = keyof typeof baselines;
export type Decisions = Map<string, string>;

export function kindOf(text: string, website = false): Kind {
  if (
    /\b(?:campus|rsvp|attendance|event (?:tool|app|registration|portal)|check[- ]?in)\b|उपस्थिति/i.test(
      text,
    )
  )
    return "campus";
  if (
    website ||
    /\b(?:web(?:site|page)?|site|landing page|e-?commerce|wordpress|shopify)\b|वेबसाइट|वेबपेज/i.test(
      text,
    )
  )
    return "website";
  if (
    /\b(?:logo|flyer|banner|poster|video|branding|reel|brochure|illustration|graphic design)\b|लोगो|वीडियो/i.test(
      text,
    )
  )
    return "design";
  return "general";
}

export function rank(items: BriefItem[], decisions: Decisions) {
  const seen = new Set<string>();
  const score = (item: BriefItem) => {
    const row = table[decisions.get(item.id) ?? ""];
    return row ? row[2] * row[3] : 1;
  };
  return items
    .filter((item) => item.label !== "confirmed")
    .sort((a, b) => score(b) - score(a))
    .filter((item) => {
      const key = decisions.get(item.id) || item.topic.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 5);
}

export function template(item: BriefItem, decisions: Decisions, kind: Kind) {
  const row = table[decisions.get(item.id) ?? ""];
  const text = row?.[4] ?? "What do you need for " + item.topic + "?";
  const choices = row
    ? [row[5], row[6]]
    : ["Keep it basic", "Discuss the details"];
  const why = row?.[7] ?? "This affects the scope of work.";
  if (decisions.get(item.id) === "copy")
    return { text: item.topic + "?", choices, why };
  if (kind === "campus" && decisions.get(item.id) === "features")
    return {
      text: "What should organisers manage?",
      choices: ["View registrations", "Manage schedules and reminders"],
      why,
    };
  if (kind === "campus" && decisions.get(item.id) === "goal")
    return {
      text: "What is the event tool for?",
      choices: ["Share event information", "Coordinate participation"],
      why,
    };
  return { text, choices, why };
}

export function questions(
  items: BriefItem[],
  decisions: Decisions,
  kind: Kind,
  drafts: Map<string, { question: string; choices: string[] }> = new Map(),
): Question[] {
  const used = new Set<string>();
  return rank(items, decisions).map((item, index) => {
    const row = template(item, decisions, kind);
    const draft = drafts.get(item.id);
    const key = draft?.question.toLowerCase();
    const useDraft = !!key && !used.has(key);
    const text = useDraft ? draft!.question : row.text;
    const choices = useDraft ? draft!.choices : row.choices;
    used.add(text.toLowerCase());
    return {
      id: "q" + (index + 1),
      itemId: item.id,
      text,
      why: row.why,
      options: [...choices, "Something else / not sure"].map((text, i) => ({
        id: "ABCD"[i] as "A" | "B" | "C" | "D",
        text,
      })),
    };
  });
}
