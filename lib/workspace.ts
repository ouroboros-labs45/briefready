import { items, restore, status, type State } from "./state";
import { openConflict } from "./output";
import { detectArchetype, type ArchetypeId } from "./context";

const ARCHIVE_KEY = "briefready.archive.v1";

export type ArchivedBrief = {
  id: string;
  title: string;
  archetype: ArchetypeId;
  updatedAt: string;
  source: State["review"]["source"];
  confirmed: number;
  pending: number;
  unclear: number;
  missing: number;
  hasConflict: boolean;
  preview: string;
  state: State;
};

export function deriveTitle(s: State): string {
  const list = items(s);
  const firstConfirmed = list.find(
    (i) => i.label === "confirmed" && i.value.trim().length > 0,
  );
  if (firstConfirmed) {
    const clean = firstConfirmed.value
      .replace(/^the client\s+(?:wants|needs|requests)\s+/i, "")
      .trim();
    if (clean.length > 6) return clean.slice(0, 68);
  }
  const firstClientSpan = s.review.spans.find((sp) => sp.speaker === "client");
  const raw = firstClientSpan
    ? s.review.text.slice(firstClientSpan.start, firstClientSpan.end)
    : s.review.text;
  const trimmed = raw.replace(/\s+/g, " ").trim();
  return trimmed.length > 64 ? trimmed.slice(0, 61) + "…" : trimmed || "Untitled brief";
}

export function summarizeState(s: State, id: string, customTitle?: string): ArchivedBrief {
  const list = items(s);
  let confirmed = 0;
  let pending = 0;
  let unclear = 0;
  let missing = 0;
  let hasConflict = false;
  for (const item of list) {
    if (openConflict(item)) hasConflict = true;
    const st = status(s, item);
    if (st.label === "confirmed") {
      if (st.pending) pending++;
      else confirmed++;
    } else if (st.label === "unclear") {
      unclear++;
    } else if (st.label === "missing") {
      missing++;
    }
  }
  const preview = s.review.text.replace(/\s+/g, " ").trim().slice(0, 140);
  return {
    id,
    title: customTitle?.trim() || deriveTitle(s),
    archetype: detectArchetype(s.review.text),
    updatedAt: new Date().toISOString(),
    source: s.review.source,
    confirmed,
    pending,
    unclear,
    missing,
    hasConflict,
    preview,
    state: s,
  };
}

export function listArchive(): ArchivedBrief[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ARCHIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: ArchivedBrief[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry.id !== "string" || !entry.state) continue;
      const checked = restore(JSON.stringify(entry.state));
      if (!checked) continue;
      valid.push({
        ...summarizeState(checked, entry.id, typeof entry.title === "string" ? entry.title : undefined),
        updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : new Date().toISOString(),
      });
    }
    return valid.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export function saveToArchive(s: State, existingId?: string, title?: string): ArchivedBrief | null {
  if (typeof window === "undefined") return null;
  try {
    const all = listArchive();
    const id = existingId || "br_" + Date.now().toString(36);
    const entry = summarizeState(s, id, title);
    const next = [entry, ...all.filter((b) => b.id !== id)].slice(0, 25);
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(next));
    return entry;
  } catch {
    return null;
  }
}

export function removeFromArchive(id: string): ArchivedBrief[] {
  if (typeof window === "undefined") return [];
  try {
    const next = listArchive().filter((b) => b.id !== id);
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}
