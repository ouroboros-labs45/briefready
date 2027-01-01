import type { BriefItem, Question, Section } from "../contract";
import { counts } from "./scope";
import { attributed, conditional, negative, tentative } from "./qualifiers";
import { fixedDate, missingMonth } from "./dates";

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
    "What should this website do for you first?",
    "Bring in new people",
    "Help the people we already serve",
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
    "What should people be able to do on the site?",
    "Only what I already asked for",
    "More, which I’ll list",
    "Interactive features affect development time.",
  ],
  exclusions: [
    "features",
    "Not included",
    2,
    2,
    "Should anything else be left out?",
    "Only what I mentioned",
    "More, which I’ll list",
    "Clear limits prevent extra work later.",
  ],
  size: [
    "features",
    "Size or quantity",
    4,
    3,
    "How many pieces do you need?",
    "Just one",
    "Several, or different sizes",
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
/** Smaller and larger ways to read an open point, for the builder. Never facts. */
const readings: Record<string, [string, string]> = {
  goal: ["Show the basic information", "Bring in enquiries as well"],
  deliverable: ["A short first version", "A finished, complete version"],
  features: ["Information only", "Forms or other tools as well"],
  exclusions: [
    "Leave out only what was named",
    "Leave out related work as well",
  ],
  attendance: ["A list of names", "A list with check-in at the event"],
  copy: ["Client sends ready material", "You prepare the missing material"],
  content: ["Client sends ready material", "You write and find the material"],
  deadline: [
    "A smaller first version, sooner",
    "The full work, with more time",
  ],
  budget: [
    "Only the essentials, within a limit",
    "The full scope, after an estimate",
  ],
  hosting: ["Client has it ready", "You set it up"],
  approval: ["One person decides", "Several people need to agree"],
  done: ["Work handed over for review", "Work launched and approved"],
};
/** When the client already gave a detail, ask about that detail instead of starting over. */
const followUps: Record<string, [string, string[]]> = {
  deliverable: [
    "Is that all you need?",
    ["Yes, only that", "No, a few more things"],
  ],
  deadline: ["Can the date move?", ["No, it is fixed", "Yes, a little"]],
  budget: [
    "Is that the most you want to spend?",
    ["Yes, that is the limit", "It can go up a little"],
  ],
  size: ["Is that number final?", ["Yes", "It may go up"]],
  pages: [
    "Do you need any other pages?",
    ["No, only that", "Yes, I’ll list more"],
  ],
  handoff: [
    "Do you need any other files?",
    ["No, only those", "Yes, I’ll list more"],
  ],
  attendance: [
    "Should it do anything else?",
    ["No, only that", "Yes, I’ll list more"],
  ],
  features: [
    "Do you need anything beyond that?",
    ["No, only that", "Yes, I’ll list more"],
  ],
};
const givenReadings: Record<string, [string, string]> = {
  deliverable: ["Only the piece they named", "That piece in several versions"],
  budget: ["Stay inside that amount", "Start there and quote extras apart"],
  size: ["Plan for that number", "Plan for growth beyond it"],
  pages: ["Only the pages they named", "Room for a few more pages"],
  features: ["Only what they named", "Related tools as well"],
  handoff: ["Only the files they named", "Those files in more sizes"],
  attendance: ["Only what they named", "Reports for organisers as well"],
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
/** Other points worth raising for each kind of work. The model picks from these. */
export const extras: Record<keyof typeof baselines, string[]> = {
  website: ["style", "budget", "hosting", "languages", "copy"],
  design: ["budget", "copy", "languages"],
  campus: ["budget", "style", "languages", "approval"],
  general: ["style", "languages"],
};
export type Kind = keyof typeof baselines;
export type Decisions = Map<string, string>;

/** The stated deliverable decides: a poster stays a poster even when a website is mentioned. */
export function kindFor(
  text: string,
  data: { website: boolean; facts: { decision: string; claim: string }[] },
): Kind {
  const made = data.facts
    .filter((f) => f.decision === "deliverable")
    .map((f) => f.claim)
    .join("\n");
  return kindOf(made) === "design" && !/\b(?:app|shop|store)\b/i.test(made)
    ? "design"
    : kindOf(text, data.website);
}
export function kindOf(text: string, website = false): Kind {
  // "No website" does not make it a website project.
  text = text.replace(
    /\b(?:no|not|without)\s+(?:an?\s+|any\s+)?(?:web)?site\b|(?:website|वेबसाइट)\s+(?:nahi|nahin|nhi|mat|नहीं|नही|मत)(?![\p{L}\p{M}])/giu,
    " ",
  );
  if (
    /\b(?:rsvp|attendance|check[- ]?in|(?:event|fest|campus|college)\b.{0,30}\b(?:tool|app|portal|registrations?))\b|उपस्थिति|(?:कॉलेज|फेस्ट|कैंपस).{0,30}(?:पोर्टल|रजिस्ट्रेशन|पंजीकरण)/i.test(
      text,
    )
  )
    return "campus";
  if (
    website ||
    /\b(?:web(?:site|page)?|site|landing page|e-?commerce|wordpress|shopify|contact form|registration (?:page|form)|home ?page)\b|वेबसाइट|वेबपेज/i.test(
      text,
    )
  )
    return "website";
  if (
    /\b(?:logos?|flyers?|banners?|posters?|videos?|branding|reels?|brochures?|illustrations?|graphic design)\b|लोगो|वीडियो/i.test(
      text,
    )
  )
    return "design";
  if (/\b(?:campus|fest|event)\b/i.test(text)) return "campus";
  if (
    /\b\d+[- ]pages?\b/i.test(text) &&
    !/\b(?:menu|cards?|brochures?|booklets?|catalog(?:ue)?s?|magazines?|report|e-?book|book|pdf|document|assignment|article|essay|thesis|slides?|ppt|presentation)\b/i.test(
      text,
    )
  )
    return "website";
  return "general";
}

export function isDisputed(item: BriefItem) {
  return item.quotes.length > 1 && item.topic.startsWith("Conflicting ");
}
export function rank(items: BriefItem[], decisions: Decisions) {
  const seen = new Set<string>();
  const score = (item: BriefItem) => {
    if (isDisputed(item)) return 18;
    if (
      decisions.get(item.id) === "deadline" &&
      item.quotes.some((q) => missingMonth(q.text))
    )
      return 16;
    const key = decisions.get(item.id) ?? "";
    // An idea nobody has agreed yet can add work, so settle it before style.
    if (
      ["", "features", "deliverable", "pages"].includes(key) &&
      item.quotes.some((q) => attributed.test(q.text) || tentative.test(q.text))
    )
      return 14;
    const row = table[key];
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

function given(item: BriefItem, key: string) {
  const said = item.quotes[0]?.text ?? "";
  if (
    !Object.hasOwn(followUps, key) ||
    item.quotes.length !== 1 ||
    said.length > 120
  )
    return false;
  // "Do you need anything beyond that?" treats open work as agreed. Asking
  // whether "60k?" is the limit does not, and keeps the client's number.
  if (
    ["features", "deliverable", "pages", "handoff", "attendance"].includes(key)
  )
    return !(
      negative.test(said) ||
      attributed.test(said) ||
      tentative.test(said) ||
      conditional.test(said) ||
      said.includes("?")
    );
  if (key === "deadline") return fixedDate.test(said);
  return /\p{N}|lakh|लाख/iu.test(said);
}

export function readingsFor(item: BriefItem, decisions: Decisions, kind: Kind) {
  const key = decisions.get(item.id) ?? "";
  // Stay consistent with a detail the client already gave.
  if (key !== "deadline" && given(item, key))
    return { floor: givenReadings[key][0], ceiling: givenReadings[key][1] };
  const { choices } = template({ ...item, quotes: [] }, decisions, kind);
  const [floor, ceiling] =
    kind === "campus" && (key === "features" || key === "goal")
      ? choices
      : (readings[key] ?? choices);
  return { floor, ceiling };
}

export function template(item: BriefItem, decisions: Decisions, kind: Kind) {
  const key = decisions.get(item.id) ?? "";
  if (isDisputed(item) && key === "size") {
    const [a, b] = item.quotes.map((q) => [...counts(q.text)]);
    const first = a.find((v) =>
      b.some((w) => w !== v && w.split(" ")[1] === v.split(" ")[1]),
    );
    const noun = first?.split(" ")[1];
    const second = b.find((v) => v.split(" ")[1] === noun);
    if (first && second)
      return {
        text: `Do you need ${first.split(" ")[0]} or ${second.split(" ")[0]} ${noun}s?`,
        choices: [first + "s", second + "s"],
        why: "The message gives two different numbers.",
      };
  }
  if (isDisputed(item) && Object.hasOwn(table, key))
    return {
      text: "Which " + table[key][1].toLowerCase() + " should I use?",
      choices: item.quotes.slice(0, 3).map((q) => q.text),
      why: "The message gives different answers for the same decision.",
    };
  const suggestion = item.quotes.find((q) => attributed.test(q.text));
  if (suggestion && (key === "features" || key === "deliverable" || !key)) {
    return {
      text: "Should we include this suggestion? “" + suggestion.text + "”",
      choices: ["Include it", "Leave it out"],
      why: "Someone suggested it. The client still needs to decide.",
    };
  }
  if (key === "deadline" && item.quotes.some((q) => missingMonth(q.text)))
    return {
      text: "Which month is the deadline in?",
      choices: ["This month", "Next month"],
      why: table.deadline[7],
    };
  if (given(item, key))
    return {
      text: `You wrote “${item.quotes[0].text.replace(/[.\s]+$/, "")}”. ${followUps[key][0]}`,
      choices: followUps[key][1],
      why: table[key][7],
    };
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
  // Only a website has visitors.
  if (key === "goal" && kind !== "website")
    return {
      text: "What should this help you do?",
      choices: ["Tell people about us", "Bring in new customers"],
      why: "The goal guides what we make first.",
    };
  // "On the site" and "landing page" make no sense for a poster or a video.
  if (key === "features" && kind !== "website")
    return {
      text: "What else must it include?",
      choices: ["Only what I listed", "More, which I’ll list"],
      why: "Each addition changes the work.",
    };
  if (key === "pages" && kind !== "website")
    return {
      text: "How many pages do you need?",
      choices: ["Just one", "Several"],
      why,
    };
  return { text, choices, why };
}

// A generated choice can quietly assume work too ("Blog plus payments").
// Reject the whole draft so its options always match the replacement question.
const agreed =
  /\b(?:already agreed|agreed upon|as (?:planned|agreed|requested|decided|confirmed)|we agreed)\b/iu;
const assumesExtra =
  /\b(?:besides|apart from|in addition to|along(?:side| with)|on top of|as well as|beyond|keep the|existing|plus)\b|\+|के अलावा/iu;
// Nobody wants a site that fails on phones, so this is not a real choice.
const noChoice = /\b(?:desktop|mobile)[- ]only\b|\bresponsive\b/i;
// The client reads these, so "Client provides photos" is wrong, and a month
// they never named is a guess.
const notForClient =
  /^(?:the )?(?:client|freelancer)\b|\b(?:january|february|march|april|june|july|august|september|october|november|december)\b/i;
const filler =
  /^(?:the|and|should|site|website|include|included|add|also|this|that|have|need|with|thinks?|want|for|our|you)$/;
const words = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? []).filter(
    (word) => !filler.test(word),
  );
const featureNames =
  /\b(?:blogs?|checkout|gallery|book(?:ings?)?|pay(?:ments?|ing)?|store|shop|dashboard|cart|accounts?|log[- ]?in|newsletter|forms?|register|registrations?|chat ?bots?|chat|calendar|videos?|reels?|posters?|flyers?|logos?|hosting)\b|ब्लॉग|बुकिंग|भुगतान/giu;
// Nearly every site has a contact form, so offering one assumes little.
const names = (line: string) =>
  (
    line
      .toLowerCase()
      .replace(/contact forms?/g, "contact")
      .match(featureNames) ?? []
  ).map((word) =>
    word
      .replace(/^book.*/, "booking")
      .replace(/^pay.*/, "payment")
      .replace(/^regist.*/, "registration")
      .replace(" ", "")
      .replace(/s$/, "")
      .replace("ब्लॉग", "blog")
      .replace("बुकिंग", "booking")
      .replace("भुगतान", "payment"),
  );
function assumesWork(
  draft: { question: string; choices: string[] },
  items: BriefItem[],
) {
  const lines = [draft.question, ...draft.choices];
  if (
    lines.some((line) => agreed.test(line) || noChoice.test(line)) ||
    draft.choices.some((line) => notForClient.test(line))
  )
    return true;
  const stated = new Set(
    items.flatMap((i) =>
      i.label === "confirmed" && i.claim && !negative.test(i.claim)
        ? names(i.claim)
        : [],
    ),
  );
  const open = (line: string) => names(line).some((word) => !stated.has(word));
  // "Besides online booking" is fine once the client asked for booking.
  if (
    assumesExtra.test(draft.question) &&
    !/^do you have\b.*\bexisting\b/i.test(draft.question) &&
    (open(draft.question) ||
      // "Help existing customers" names no work at all.
      (!names(draft.question).length &&
        !/\bexisting\b|\bcontact form\b/i.test(draft.question)))
  )
    return true;
  // "Booking plus a gallery" offers the gallery. "Blog plus payments" takes
  // the blog as agreed.
  if (
    draft.choices.some((line) => {
      const at = line.search(/\bplus\b|\+|\bas well as\b|\balong with\b/i);
      return at > 0
        ? open(line.slice(0, at))
        : assumesExtra.test(line) && open(line);
    })
  )
    return true;
  // "Should the site include a blog? Yes / No" asks. It assumes nothing, unless
  // the open work is the subject: "Should the blog have comments?"
  const subject = draft.question.match(
    /^(?:should|will|does|can|is) (?:the|your|our) (.+?) (?:have|include|show|support|allow|use|need|accept)\b/i,
  )?.[1];
  if (
    /^(?:should|do|does|will|would|can|is|are)\b/i.test(draft.question) &&
    draft.choices.some((line) =>
      /\b(?:no|not|skip|without|neither|leave)\b/i.test(line),
    ) &&
    !(subject && open(subject))
  )
    return false;
  if (open(draft.question)) return true;
  if (
    draft.choices.some(
      (line) => /\b(?:the|your|our)\s+/i.test(line) && open(line),
    )
  )
    return true;
  const alternatives = draft.choices.map(names);
  return alternatives[0]?.some(
    (word) =>
      !stated.has(word) &&
      alternatives.every((choice) => choice.includes(word)) &&
      !draft.choices.some((choice) => negative.test(choice)),
  );
}

export function questions(
  items: BriefItem[],
  decisions: Decisions,
  kind: Kind,
  drafts: Map<string, { question: string; choices: string[] }> = new Map(),
): Question[] {
  const used = new Set<string>();
  const top = rank(items, decisions);
  // Someone else's idea gets its own question, so no other one may ask it too.
  const ideas = new Set(
    top
      .filter((i) => i.quotes.some((q) => attributed.test(q.text)))
      .flatMap((i) => words(i.topic + " " + i.quotes[0].text)),
  );
  const asked = items.some(
    (i) =>
      i.label === "confirmed" &&
      (i.section === "features" || decisions.get(i.id) === "features") &&
      !/^(?:Not included|Pages|Size or quantity)$/.test(i.topic),
  );
  return top.map((item, index) => {
    const draft = drafts.get(item.id);
    const unsafe =
      draft &&
      (assumesWork(draft, items) ||
        (/^(?:should|do you (?:want|need)|is)\b/i.test(draft.question) &&
          words(draft.question).some((word) => ideas.has(word))));
    const row = template(
      unsafe &&
        !isDisputed(item) &&
        !item.quotes.some((q) => attributed.test(q.text)) &&
        ["features", "deliverable", "pages", "attendance"].includes(
          decisions.get(item.id) ?? "",
        )
        ? { ...item, quotes: [] }
        : item,
      decisions,
      kind,
    );
    // "Only what I asked for" needs something they asked for.
    if (row.choices[0] === table.features[5] && !asked)
      row.choices = [
        "Read about us and contact us",
        "Book, order or pay online",
      ];
    const key = draft?.question.toLowerCase();
    const useDraft =
      !!key &&
      !unsafe &&
      !isDisputed(item) &&
      !item.quotes.some((q) => attributed.test(q.text)) &&
      !used.has(key) &&
      !(
        decisions.get(item.id) === "deadline" &&
        item.quotes.some((q) => missingMonth(q.text))
      );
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
