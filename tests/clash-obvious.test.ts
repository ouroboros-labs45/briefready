import { expect, it } from "vitest";
import { conflict } from "../lib/server/conflict";
import type { Review } from "../lib/contract";

/** One sentence of work, one limit, and the claim the AI made about the work. */
function warn(work: string, limit: string, key = "deadline", claim = work) {
  const text = work + " " + limit;
  const spans = [
    { id: "S1", start: 0, end: work.length, speaker: "client" as const },
    {
      id: "S2",
      start: work.length + 1,
      end: text.length,
      speaker: "client" as const,
    },
  ];
  const quote = (n: number) => ({
    spanId: spans[n].id,
    start: spans[n].start,
    end: spans[n].end,
    text: text.slice(spans[n].start, spans[n].end),
  });
  const review: Review = {
    version: 1,
    source: "model",
    text,
    spans,
    vague: [],
    questions: [],
    items: [
      {
        id: "work",
        section: "project",
        topic: "Deliverable",
        claim,
        label: "confirmed",
        quotes: [quote(0)],
        support: "ok",
        readings: null,
      },
      {
        id: key,
        section: "constraints",
        topic: key,
        claim: limit,
        label: "confirmed",
        quotes: [quote(1)],
        support: "ok",
        readings: null,
      },
    ],
  };
  conflict(
    review,
    new Map([
      ["work", "deliverable"],
      [key, key],
    ]),
  );
  return review.questions[0]?.text;
}

const uber =
  "Hi, I need an app like Uber for my town with live GPS tracking, driver app and payments on iOS and Android.";
it("warns about the obvious example, by time and by budget", () => {
  const claim = "The client needs an app like Uber for their town.";
  expect(warn(uber, "Need it by Friday.", "deadline", claim)).toMatch(
    /^“by Friday” looks tight/,
  );
  expect(warn(uber, "Budget is Rs 10,000.", "budget", claim)).toMatch(
    /^“Rs 10,000” looks tight/,
  );
});
it("warns when the claim is worded differently from the Hinglish quote", () => {
  const work = "Bhai Swiggy jaisa app chahiye apne sheher ke liye.";
  for (const claim of [
    "Client wants a Swiggy-like app for their own city.",
    "Client wants an app like Swiggy for their own city.",
  ])
    expect(warn(work, "Friday tak de dena.", "deadline", claim)).toBeDefined();
});
it.each([
  "Build an app like uber",
  "We want a marketplace like Amazon",
  "I need an app similar to Swiggy for my town",
  "Mujhe Uber jaisa app chahiye",
  "Zomato jaisi ek app banani hai",
  "We need a Zomato-like app",
  "Build an Uber-style mobile app",
  "We need an app on iOS and Android",
  "Need an app with live GPS for drivers",
  "I run a salon and need an Android app for booking",
])("counts as big work: %s", (work) => {
  expect(warn(work, "Need it by Friday.")).toBeDefined();
});
it.each([
  "Something like an app, maybe",
  "Something like an app",
  "An app like the one we have",
  "Maybe an app like Uber",
  "Also an app like Uber",
  "An app like Uber in phase 2",
  "Poster for an app like Uber",
  "Poster for a Swiggy-like app",
  "An Apple-like website",
  "Maybe a Swiggy-like app",
  "A website like Apple",
  "A poster like Uber uses",
  "Pehle Uber jaisa app socha tha, ab sirf ek poster chahiye.",
  "One page site for my bakery",
  "We run a delivery app for Android and iOS",
  "I own a marketplace like Amazon",
  "Our company built a mobile app",
  "Hamari ek delivery app hai",
])("stays quiet about: %s", (work) => {
  expect(warn(work, "Need it by Friday.")).toBeUndefined();
});
it.each([
  ["Need it by Friday.", "by Friday"],
  ["We launch before Monday", "before Monday"],
  ["Friday tak de dena", "Friday tak"],
  ["Deadline is Tuesday", "Tuesday"],
  ["शुक्रवार तक चाहिए", "शुक्रवार तक"],
  ["Need it by Friday for Rs 10,000", "by Friday"],
])("reads %s as a very short time", (limit, words) => {
  expect(warn("Build a mobile app", limit)).toContain("“" + words + "”");
});
it.each([
  "Every Friday",
  "Friday posts",
  "We are open Friday",
  "By next Friday",
  "By Friday 22 January",
  "By Friday, 12th March",
  "By Friday, the 30th",
  "By Friday next week",
  "By Friday in two weeks",
  "First mockup by Friday",
  "Maybe by Friday",
  "I will send the logo by Friday",
])("does not read %s as a very short deadline", (limit) => {
  expect(warn("Build a mobile app", limit)).toBeUndefined();
});
