import { describe, expect, it } from "vitest";
import { split } from "../lib/split";
import { fallback } from "../lib/server/fallback";
import { groups } from "../lib/output";
import { items, start } from "../lib/state";
import { covers } from "../lib/server/scope";
import { detectArchetype, inferContext, estimateItemRisk } from "../lib/context";
import { checkCommonsGuard } from "../lib/commons";
import type { BriefItem } from "../lib/contract";

describe("Live-tested bug regressions", () => {
  it("isolates [10:14 AM] Dev (You) from Rohan (Client) in split() and fallback()", () => {
    const chat = `[10:12 AM] Rohan (Client): Hi bhai, need a modern clean app like Uber for my laundry pickup startup in Pune. Need it live by Friday asap.
[10:14 AM] Dev (You): For Friday we'd probably only manage a simple landing page with a WhatsApp booking button.
[10:15 AM] Rohan (Client): Actually make it 5 screens max, skip iOS for now, Android only.`;
    const parsed = split(chat);
    const devSpan = parsed.spans.find((s) =>
      chat.slice(s.start, s.end).includes("landing page"),
    );
    const clientSpan = parsed.spans.find((s) =>
      chat.slice(s.start, s.end).includes("5 screens max"),
    );
    expect(devSpan?.speaker).toBe("builder");
    expect(clientSpan?.speaker).toBe("client");

    const rev = fallback(chat);
    const allQuotes = rev.items.flatMap((i) => i.quotes.map((q) => q.text));
    expect(allQuotes.some((q) => q.includes("landing page"))).toBe(false);
    expect(allQuotes.some((q) => q.includes("booking"))).toBe(false);
  });

  it("keeps Deadline under Limits and dates, never Not included, and separates asset share", () => {
    const text =
      "Hey! We need 3 Instagram promo reels (30 seconds each) and 1 A3 print poster for our IIT Patna annual tech fest Celesta. Final files needed by 18 October. No paid budget since this is a student club collab, we will share the official logo and brand colors tomorrow. Please don't use copyrighted music.";
    const rev = fallback(text);
    const checklist = groups(start(rev), true);
    const notIncluded = checklist.find((g) => g.title === "Not included");
    const limits = checklist.find((g) => g.title === "Limits and dates");
    expect(notIncluded?.items.some((i) => i.topic === "Deadline")).toBe(false);
    expect(limits?.items.some((i) => i.topic === "Deadline")).toBe(true);
  });

  it("marks size and budget covered when confirmed Main goal states 'for 20 Instagram reels at ₹500 per reel'", () => {
    const text =
      "Looking for an editor for 20 Instagram reels at ₹500 per reel.";
    const item: BriefItem = {
      id: "goal",
      section: "project",
      topic: "Main goal",
      claim: "The client wants an editor for 20 Instagram reels at 500 rupees per reel.",
      label: "confirmed",
      quotes: [{ spanId: "S1", start: 0, end: text.length, text }],
      support: "ok",
      readings: null,
    };
    expect(covers(item, "size")).toBe(true);
    expect(covers(item, "budget")).toBe(true);
  });
});

describe("3-Lens Context, Risk Framing & Anti-LARP Commons Guard", () => {
  it("routes Celesta reels + poster to video-media, never a web portal", () => {
    const text =
      "We need 3 Instagram promo reels (30 seconds each) and 1 A3 print poster for our IIT Patna annual tech fest Celesta. Final files needed by 18 October.";
    expect(detectArchetype(text)).toBe("video-media");
    const ctx = inferContext(fallback(text));
    expect(ctx.archetype).toBe("video-media");
    expect(ctx.project.heading.toLowerCase()).toContain("video");
  });

  it("estimates higher day swing for core scope forks than sign-off items", () => {
    const rev = fallback("Build a website soon.");
    const list = items(start(rev));
    const goal = list.find((i) => i.id === "goal");
    const done = list.find((i) => i.id === "done");
    expect(goal && done).toBeTruthy();
    const gRisk = estimateItemRisk(goal!);
    const dRisk = estimateItemRisk(done!);
    expect(gRisk.maxDays).toBeGreaterThan(dRisk.maxDays);
  });

  it("blocks monetary disclosures and LinkedIn LARP in Commons Guard", () => {
    expect(
      checkCommonsGuard("How I charged ₹2 lakh for a site", "Here is my hourly rate breakdown and revenue."),
    ).toMatchObject({ ok: false, code: "money" });
    expect(
      checkCommonsGuard("Unpopular opinion on freelancing", "We crushed it 10x this month. Agree? DM me \"READY\"!"),
    ).toMatchObject({ ok: false, code: "larp" });
    expect(
      checkCommonsGuard(
        "Locking revision rounds on print posters",
        "Always confirm whether editable Figma or AI files are included before starting layout exploration.",
      ),
    ).toEqual({ ok: true });
  });
});
