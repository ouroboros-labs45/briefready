import { Review, type Quote } from "../contract";

/** The bakery example from our plan, written by hand. Used until the engine is connected, and for tests. */
const text =
  "Build a modern website quickly for my bakery.\nNeeds to look premium and work on phones.";
const cut = text.indexOf("\n");
const spans = [
  { id: "S1", start: 0, end: cut, speaker: "client" as const },
  { id: "S2", start: cut + 1, end: text.length, speaker: "client" as const },
];

const quote = (words: string): Quote => {
  const start = text.indexOf(words);
  if (start < 0) throw new Error(`"${words}" is not in the sample`);
  const end = start + words.length;
  return {
    spanId: spans.find((s) => start >= s.start && end <= s.end)!.id,
    start,
    end,
    text: words,
  };
};

export const sample: Review = Review.parse({
  version: 1,
  text,
  source: "sample",
  spans,
  items: [
    {
      id: "project",
      section: "project",
      topic: "Project",
      claim: "Website for a bakery",
      label: "confirmed",
      quotes: [quote("website"), quote("for my bakery")],
      support: "ok",
      readings: null,
    },
    {
      id: "phones",
      section: "features",
      topic: "Mobile support",
      claim: "Works on phones",
      label: "confirmed",
      quotes: [quote("work on phones")],
      support: "ok",
      readings: null,
    },
    {
      id: "style",
      section: "constraints",
      topic: "Visual style",
      claim: null,
      label: "unclear",
      quotes: [quote("modern"), quote("premium")],
      support: "unchecked",
      readings: {
        floor: "Simple type and a neutral palette",
        ceiling: "Custom lettering and animated illustrations",
      },
    },
    {
      id: "deadline",
      section: "dates",
      topic: "Deadline",
      claim: null,
      label: "unclear",
      quotes: [quote("quickly")],
      support: "unchecked",
      readings: { floor: "2 to 3 weeks", ceiling: "4 to 5 days" },
    },
    {
      id: "goal",
      section: "project",
      topic: "Main goal",
      claim: null,
      label: "missing",
      quotes: [],
      support: "unchecked",
      readings: {
        floor: "Menu, hours, map and a WhatsApp link",
        ceiling: "Online orders, UPI and delivery slots",
      },
    },
    {
      id: "content",
      section: "responsibilities",
      topic: "Who provides text, logo and photos",
      claim: null,
      label: "missing",
      quotes: [],
      support: "unchecked",
      readings: {
        floor: "The client supplies it",
        ceiling: "The builder writes and designs it",
      },
    },
    {
      id: "pages",
      section: "features",
      topic: "Number of pages",
      claim: null,
      label: "missing",
      quotes: [],
      support: "unchecked",
      readings: {
        floor: "One page",
        ceiling: "Separate pages for menu, orders and contact",
      },
    },
    {
      id: "done",
      section: "done",
      topic: "What counts as done",
      claim: null,
      label: "missing",
      quotes: [],
      support: "unchecked",
      readings: {
        floor: "Published site",
        ceiling: "Published site with a tested order flow",
      },
    },
  ],
  vague: [
    { quote: quote("modern"), itemId: "style" },
    { quote: quote("quickly"), itemId: "deadline" },
    { quote: quote("premium"), itemId: "style" },
  ],
  questions: [
    {
      id: "q1",
      itemId: "goal",
      text: "What should the site do?",
      options: [
        { id: "A", text: "Show the menu and opening hours" },
        { id: "B", text: "Take orders online" },
        { id: "C", text: "Something else / not sure" },
      ],
      why: "Pages, content and time all depend on this.",
    },
    {
      id: "q2",
      itemId: "deadline",
      text: "When do you need it?",
      options: [
        { id: "A", text: "Within 7 days" },
        { id: "B", text: "In 2 to 3 weeks" },
        { id: "C", text: "Another date / not sure" },
      ],
      why: "“Quickly” could mean days or weeks.",
    },
    {
      id: "q3",
      itemId: "content",
      text: "Who will provide the text, logo and photos?",
      options: [
        { id: "A", text: "I will" },
        { id: "B", text: "You will" },
        { id: "C", text: "Something else / not sure" },
      ],
      why: "Late content is a common cause of delay.",
    },
  ],
});
