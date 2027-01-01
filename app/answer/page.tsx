import type { Metadata } from "next";
import { AnswerForm } from "./answer-form";

// Answers are read from the # fragment in the browser only. Keep this page
// out of search results and never send the address as a referrer.
export const metadata: Metadata = {
  title: "Your answers · BriefReady",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function AnswerPage() {
  return <AnswerForm />;
}
