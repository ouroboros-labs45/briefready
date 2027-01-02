import type { State } from "./state";
import { split } from "./split";

export type DiffItem = {
  kind: "new" | "changed" | "exclusion" | "deadline";
  label: string;
  sentence: string;
};

const EXCLUSION_RE =
  /\b(?:no|skip|drop|cancel|remove|without|don'?t need|not needed|leave out|nahi|hata)\b|नहीं/i;
const DATE_RE =
  /\b(?:\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|next week|tomorrow|\d+\s+(?:days?|weeks?|months?))\b/i;
const SHIFT_RE =
  /\b(?:actually|instead|change|changed|update|make it|add|also need|plus|move|push|extend)\b/i;

/**
 * Compares an unstructured follow-up message from the client against the
 * original brief text to surface new requirements, exclusions, and shifts.
 */
export function diffFollowUp(s: State, followUp: string): DiffItem[] {
  const clean = followUp.trim();
  if (!clean) return [];
  const originalLower = s.review.text.toLowerCase();
  const parsed = split(clean);
  const diffs: DiffItem[] = [];

  for (const sp of parsed.spans) {
    if (sp.speaker !== "client") continue;
    const sentence = clean.slice(sp.start, sp.end).trim();
    if (sentence.length < 6) continue;
    if (originalLower.includes(sentence.toLowerCase())) continue;

    if (EXCLUSION_RE.test(sentence)) {
      diffs.push({
        kind: "exclusion",
        label: "New exclusion or cut",
        sentence,
      });
    } else if (DATE_RE.test(sentence)) {
      diffs.push({
        kind: "deadline",
        label: "Date or timeline update",
        sentence,
      });
    } else if (SHIFT_RE.test(sentence)) {
      diffs.push({
        kind: "changed",
        label: "Scope shift or revision",
        sentence,
      });
    } else {
      diffs.push({
        kind: "new",
        label: "New client detail",
        sentence,
      });
    }
  }
  return diffs;
}
