export type CommonsKind = "field-note" | "playbook" | "open-brief";

export type CommonsEntry = {
  id: string;
  kind: CommonsKind;
  title: string;
  archetype: string;
  authorRole: string;
  summary: string;
  details: string[];
  /** Optional raw request prompt that opens straight in BriefReady Studio. */
  sampleRequest?: string;
  createdAt: string;
  savedCount: number;
};

const STORAGE_KEY = "briefready.commons.v1";

const MONEY_PATTERN =
  /(?:₹|\$|€|£|\brs\.?\s*\d|\binr\b|\busd\b|\b\d[\d,.]*\s*(?:k|lakh|lakhs|crore|crores|rupees|dollars)\b|\b(?:hourly rate|day rate|salary|income|revenue|earned|charging|6-figure|six-figure|per month|\/mo|\/hr|mrp|retainer fee|budget of)\b)/iu;

const LARP_PATTERN =
  /\b(?:agree\?|thoughts\?|comment\s+["'“]|dm\s+me\s+["'“]|hustle|grinding|crushed it|secret sauce|10x your|game[- ]?changer|unpopular opinion|here'?s what nobody tells you|follow for more)\b/i;

export type GuardResult =
  | { ok: true }
  | { ok: false; code: "money" | "larp" | "short"; reason: string };

/**
 * Enforces BriefReady Commons rules: zero monetary/income disclosures and zero
 * LinkedIn-style engagement bait. Only structured, actionable scoping substance.
 */
export function checkCommonsGuard(title: string, body: string): GuardResult {
  const combined = `${title}\n${body}`.trim();
  if (title.trim().length < 8 || body.trim().length < 24) {
    return {
      ok: false,
      code: "short",
      reason:
        "Add a specific title (8+ chars) and concrete scope lessons or deliverables (24+ chars).",
    };
  }
  if (MONEY_PATTERN.test(combined)) {
    return {
      ok: false,
      code: "money",
      reason:
        "Zero-Money Rule: Remove prices, rates, salaries, or income numbers. Share scope patterns and decision lessons instead.",
    };
  }
  if (LARP_PATTERN.test(combined)) {
    return {
      ok: false,
      code: "larp",
      reason:
        "Anti-LARP Rule: Skip hype, engagement bait ('Agree?', 'DM me'), or hustle slogans. Write concrete project facts.",
    };
  }
  return { ok: true };
}

export const SEED_COMMONS: CommonsEntry[] = [
  {
    id: "fn-uber-anchor",
    kind: "field-note",
    title: "When a founder asks for an 'app like Uber' on a 1-week timeline",
    archetype: "Product & App",
    authorRole: "Independent mobile engineer · Bengaluru",
    summary:
      "Founders rarely mean live driver dispatch in Week 1—they use a consumer brand name to describe the category. Asking 'which 5 screens prove the flow first?' cuts scoping calls from 2 hours to 10 minutes.",
    details: [
      "Trap: Quoting live GPS tracking and dual iOS/Android apps before confirming if manual WhatsApp dispatch works for v1.",
      "Question that settles it: 'Start with a 5-screen Android prototype + manual status updates, or extend timeline for live tracking?'",
      "Outcome: Prevents scope resentment without prematurely anchoring on money.",
    ],
    createdAt: "2026-12-28",
    savedCount: 41,
  },
  {
    id: "fn-smb-content-stall",
    kind: "field-note",
    title: "Local clinics & bakeries assume copy and photos are included",
    archetype: "Business Website",
    authorRole: "Freelance web developer · Pune",
    summary:
      "Three out of four small-business site delays happen after the layout is done because nobody agreed who writes service descriptions or shoots real photos.",
    details: [
      "Trap: Writing 'content TBA' in a chat instead of listing Client Provides as a separate blocker track.",
      "Question that settles it: 'Will you send final text & photos before kickoff, or should we launch with placeholder copy first?'",
      "Rule: Tie launch date strictly to 'X days after final client assets arrive'.",
    ],
    createdAt: "2026-12-29",
    savedCount: 34,
  },
  {
    id: "fn-campus-committee",
    kind: "field-note",
    title: "College fest WhatsApp groups have 4 voices and 0 final approvers",
    archetype: "Campus Event",
    authorRole: "Student tech lead · IIT Patna",
    summary:
      "Design leads, sponsorship leads, and cultural secretaries drop conflicting edits in the same group thread. Isolate one client approver before exporting print or shipping portals.",
    details: [
      "Trap: Treating a teammate's casual suggestion in the group chat as a confirmed requirement.",
      "Question that settles it: 'Who has final sign-off before files go to print or registrations open?'",
      "Guardrail: Name explicit out-of-scope items (e.g. copyrighted audio, late sponsor logo swaps).",
    ],
    createdAt: "2026-12-30",
    savedCount: 29,
  },
  {
    id: "pb-clinic-static",
    kind: "playbook",
    title: "4-Page Local Clinic Informational Website (Zero-Booking Guardrail)",
    archetype: "Business Website",
    authorRole: "Verified Scope Playbook",
    summary:
      "Clean baseline for clinics, studios, and local practices that need credibility fast without getting dragged into appointment engines or payment gateways.",
    details: [
      "Confirmed baseline: Home, Services, Team/Doctors, Contact + mobile-first layout.",
      "Explicit exclusions: No online booking engine, no payment gateway, no patient portal.",
      "Client blockers: Clinic photos, doctor bios, Google Maps link, domain access.",
    ],
    sampleRequest:
      "We run a small dental clinic in Bengaluru and need a 4-page website: Home, Services, Doctors, Contact. No online booking and no payment gateway needed. We will share doctor photos and clinic details by Monday. Launch soon.",
    createdAt: "2026-12-27",
    savedCount: 52,
  },
  {
    id: "pb-reels-batch",
    kind: "playbook",
    title: "Short-Form Reels Batch + Print Poster Handover (Event / Creator)",
    archetype: "Video & Media",
    authorRole: "Verified Scope Playbook",
    summary:
      "Separates pilot-clip approval, caption treatment, audio copyright rules, and editable source-file handover so batch editing never spirals into unlimited tweaks.",
    details: [
      "Confirmed baseline: Fixed clip count, duration target, aspect ratio, and single pilot approval.",
      "Explicit exclusions: No copyrighted audio tracks, no raw project file handover unless agreed.",
      "Definition of done: Final rendered MP4s + CMYK 300 DPI print PDF approved by named lead.",
    ],
    sampleRequest:
      "Hey! We need 3 Instagram promo reels (30 seconds each) and 1 A3 print poster for our annual college tech fest. Final files needed by 18 October. We will share the official logo and brand colors tomorrow. Please don't use copyrighted music.",
    createdAt: "2026-12-29",
    savedCount: 38,
  },
  {
    id: "pb-hinglish-mvp",
    kind: "playbook",
    title: "Hinglish Multi-Speaker Chat → Phase-1 Android MVP Boundary",
    archetype: "Product & App",
    authorRole: "Verified Scope Playbook",
    summary:
      "Demonstrates builder-line exclusion, Hinglish normalization, scope-vs-deadline clash detection, and separating iOS exclusions from open payment questions.",
    details: [
      "Speaker discipline: Builder suggestions in the pasted chat are excluded from client evidence.",
      "Clash flag: Surfaces consumer-app scope colliding with a same-week Friday deadline.",
      "Questions: Prioritizes Phase-1 trade-off and platform boundary before micro-details.",
    ],
    sampleRequest:
      "[10:12 AM] Rohan (Client): Hi bhai, need a modern clean app like Uber for my laundry pickup startup in Pune. Need it live by Friday asap. Could you do UPI payments too?\n[10:14 AM] Dev (You): For Friday we'd probably only manage a simple landing page with a WhatsApp booking button.\n[10:15 AM] Rohan (Client): Actually make it 5 screens max, skip iOS for now, Android only. Let me know fast!",
    createdAt: "2026-12-31",
    savedCount: 47,
  },
  {
    id: "ob-architecture-portfolio",
    kind: "open-brief",
    title: "Minimalist Architecture Studio Portfolio — 4 Pages Confirmed",
    archetype: "Business Website",
    authorRole: "Client · Architecture Studio, Ahmedabad",
    summary:
      "Structured client brief looking for a frontend partner. Core pages and static scope are confirmed; only visual reference, launch date, and photo handover remain open.",
    details: [
      "Confirmed: 4 pages (Home, Projects, About, Contact) — informational portfolio only.",
      "Client provides: High-res architectural photography and project write-ups.",
      "Open decisions: Launch date window and whether project pages need filter categories.",
    ],
    sampleRequest:
      "We need a simple portfolio website for our architecture studio in Ahmedabad. 4 pages: Home, Projects, About, Contact. No blog or e-commerce needed. We already have final photography and project descriptions ready. Looking to launch next month.",
    createdAt: "2027-01-01",
    savedCount: 19,
  },
  {
    id: "ob-podcast-edit",
    kind: "open-brief",
    title: "6-Episode Student Founder Podcast — Audio Cleanup + Clips",
    archetype: "Video & Media",
    authorRole: "Client · Campus Entrepreneurship Cell",
    summary:
      "Zero-bidding collaboration brief with raw multi-track recordings ready on Drive. Seeking an editor to align on intro style, subtitle format, and turnaround per episode.",
    details: [
      "Confirmed: 6 episodes edited from existing raw recordings, plus 2 vertical highlight clips per episode.",
      "Not included: Studio recording, guest outreach, or custom music composition.",
      "Open decisions: Subtitle language (English vs Hinglish) and review turnaround window.",
    ],
    sampleRequest:
      "We recorded 6 episodes of our campus founder podcast and need clean audio/video edits plus 2 vertical highlight clips per episode. Raw footage is already on Google Drive. No custom music needed, use royalty-free intro. First episode draft needed in 10 days.",
    createdAt: "2027-01-01",
    savedCount: 23,
  },
];

export function loadCommons(): CommonsEntry[] {
  if (typeof window === "undefined") return SEED_COMMONS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED_COMMONS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SEED_COMMONS;
    const custom = parsed.filter(
      (e): e is CommonsEntry =>
        e && typeof e.id === "string" && typeof e.title === "string",
    );
    const seedIds = new Set(SEED_COMMONS.map((s) => s.id));
    const uniqueCustom = custom.filter((c) => !seedIds.has(c.id));
    return [...uniqueCustom, ...SEED_COMMONS];
  } catch {
    return SEED_COMMONS;
  }
}

export function addCommonsEntry(
  entry: Omit<CommonsEntry, "id" | "createdAt" | "savedCount">,
): { ok: true; entry: CommonsEntry; all: CommonsEntry[] } | { ok: false; reason: string } {
  const guard = checkCommonsGuard(
    entry.title,
    [entry.summary, ...entry.details, entry.sampleRequest ?? ""].join("\n"),
  );
  if (!guard.ok) return { ok: false, reason: guard.reason };
  const created: CommonsEntry = {
    ...entry,
    id: "cm_" + Date.now().toString(36),
    createdAt: new Date().toISOString().slice(0, 10),
    savedCount: 1,
  };
  const current = loadCommons();
  const seedIds = new Set(SEED_COMMONS.map((s) => s.id));
  const nextCustom = [created, ...current.filter((c) => !seedIds.has(c.id))];
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextCustom));
    } catch {
      // Ignore storage quota issues; return updated in-memory list.
    }
  }
  return { ok: true, entry: created, all: [created, ...current] };
}
