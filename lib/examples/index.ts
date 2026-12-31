import { Review, type BriefItem, type Question } from "../contract";
import { split } from "../split";
import { sample } from "./bakery";

function example(text: string, client?: string) {
  const message = split(text);
  message.identify(client);
  const quote = (words: string) => {
    const start = text.indexOf(words);
    const end = start + words.length;
    const span = message.spans.find(
      (p) => p.start <= start && p.end >= end && p.speaker === "client",
    );
    if (!span) throw Error("Expected client words");
    return { spanId: span.id, start, end, text: words };
  };
  const fact = (
    id: string,
    section: BriefItem["section"],
    topic: string,
    claim: string,
    words: string,
  ): BriefItem => ({
    id,
    section,
    topic,
    claim,
    label: "confirmed",
    quotes: [quote(words)],
    support: "ok",
    readings: null,
  });
  const gap = (
    id: string,
    section: BriefItem["section"],
    topic: string,
    floor: string,
    ceiling: string,
    words?: string,
  ): BriefItem => ({
    id,
    section,
    topic,
    claim: null,
    label: words ? "unclear" : "missing",
    quotes: words ? [quote(words)] : [],
    support: "unchecked",
    readings: { floor, ceiling },
  });
  const ask = (
    id: string,
    text: string,
    a: string,
    b: string,
    why: string,
  ): Question => ({
    id: "q-" + id,
    itemId: id,
    text,
    options: [
      { id: "A", text: a },
      { id: "B", text: b },
      { id: "C", text: "Something else / not sure" },
    ],
    why,
  });
  const review = (
    items: BriefItem[],
    questions: Question[],
    word: string,
    itemId: string,
  ) =>
    Review.parse({
      version: 1,
      source: "sample",
      text,
      spans: message.spans,
      items,
      questions,
      vague: [{ quote: quote(word), itemId }],
    });
  return { fact, gap, ask, review };
}

const design = example(
  "Subject: Launch artwork\nPlease design a logo and a flyer for Paper Kite.\nI want a bold look.\nThe client will provide the copy.\nNo printing.\nThanks, Nira",
);
const chat = example(
  "Vani: College fest ke liye registration form chahiye.\nTej: Payment bhi add karun?\nVani: Nahi, free entry hai.\nVani: Form simple hona chahiye.\nTej: Friday tak kar dunga.",
  "Vani",
);

export const examples = [
  { name: "Bakery", description: "Website request", review: sample },
  {
    name: "Design",
    description: "Logo and flyer email",
    review: design.review(
      [
        design.fact(
          "art",
          "project",
          "Artwork",
          "Logo and flyer for Paper Kite",
          "design a logo and a flyer for Paper Kite",
        ),
        design.fact(
          "copy",
          "responsibilities",
          "Copy",
          "The client will provide the copy",
          "The client will provide the copy",
        ),
        design.fact(
          "printing",
          "features",
          "Printing",
          "No printing",
          "No printing",
        ),
        design.gap(
          "style",
          "constraints",
          "Visual style",
          "Strong type",
          "Custom illustrations",
          "bold",
        ),
        design.gap(
          "files",
          "done",
          "Handoff",
          "PNG and PDF exports",
          "Exports and editable source files",
        ),
        design.gap("deadline", "dates", "Deadline", "Two weeks", "One week"),
      ],
      [
        design.ask(
          "files",
          "Which files do you need?",
          "PNG and PDF exports",
          "Exports and editable source files",
          "The file types affect handoff.",
        ),
        design.ask(
          "style",
          "What should stand out?",
          "Strong type",
          "Custom illustrations",
          "This guides the design.",
        ),
        design.ask(
          "deadline",
          "When do you need the artwork?",
          "In two weeks",
          "In one week",
          "Timing affects revisions.",
        ),
      ],
      "bold",
      "style",
    ),
  },
  {
    name: "Campus",
    description: "Event registration chat",
    review: chat.review(
      [
        chat.fact(
          "event",
          "project",
          "Event",
          "College fest registration form",
          "College fest ke liye registration form chahiye",
        ),
        chat.fact(
          "entry",
          "constraints",
          "Entry fee",
          "Free entry",
          "free entry hai",
        ),
        chat.gap(
          "form",
          "features",
          "Form fields",
          "Name and email",
          "Name, email and course",
          "simple",
        ),
        chat.gap(
          "tracking",
          "features",
          "Registration",
          "RSVP only",
          "RSVP and attendance tracking",
        ),
        chat.gap("deadline", "dates", "Deadline", "Next week", "This week"),
      ],
      [
        chat.ask(
          "tracking",
          "What should the form track?",
          "RSVP only",
          "RSVP and attendance tracking",
          "Tracking changes the work.",
        ),
        chat.ask(
          "form",
          "Which details should we collect?",
          "Name and email",
          "Name, email and course",
          "This sets the form length.",
        ),
        chat.ask(
          "deadline",
          "When should registration open?",
          "Next week",
          "This week",
          "The launch date affects testing.",
        ),
      ],
      "simple",
      "form",
    ),
  },
];
