export type CommonsGroup =
  | "web-stores"
  | "apps-mvps"
  | "design-media"
  | "campus-clubs"
  | "open-briefs";

export type CommonsComment = {
  id: string;
  author: string;
  role: string;
  body: string;
  createdAt: string;
  votes: number;
};

export type CommonsThread = {
  id: string;
  group: CommonsGroup;
  title: string;
  author: string;
  role: string;
  body: string;
  /** Automatically extracted takeaways from the conversation (never forces rigid forms). */
  takeaways: string[];
  /** Optional client request snippet that opens straight in BriefReady Studio. */
  sampleRequest?: string;
  createdAt: string;
  votes: number;
  comments: CommonsComment[];
};

export const COMMONS_GROUPS: {
  id: CommonsGroup;
  name: string;
  tagline: string;
}[] = [
  {
    id: "web-stores",
    name: "Web & Stores",
    tagline: "Clinics, bakeries, portfolios, Shopify & local businesses",
  },
  {
    id: "apps-mvps",
    name: "Apps & MVPs",
    tagline: "Founders, mobile builds, internal tools & scope trade-offs",
  },
  {
    id: "design-media",
    name: "Design & Media",
    tagline: "Reels, YouTube edits, brand kits, print & handoff files",
  },
  {
    id: "campus-clubs",
    name: "Campus & Clubs",
    tagline: "Fest portals, club design teams & committee approvals",
  },
  {
    id: "open-briefs",
    name: "Open Briefs",
    tagline: "Clients & builders aligning on real scoped work",
  },
];

const STORAGE_KEY = "briefready.commons.v2";

const SENSITIVE_AMOUNTS =
  /(?:₹\s*[\d,]+(?:\.\d+)?(?:\s*(?:k|lakh|lakhs|crore|crores))?|\$\s*[\d,]+(?:\.\d+)?k?|\b(?:rs\.?|inr)\s*[\d,]+(?:\.\d+)?(?:\s*(?:k|lakh|lakhs))?\b)/giu;

/** Optional privacy helper if a poster chooses to mask exact numbers before sharing. */
export function maskAmounts(text: string): string {
  return text.replace(SENSITIVE_AMOUNTS, "[amount]");
}

/**
 * Lightweight automatic scanner that extracts actionable takeaways from a
 * casual conversational thread so Studio's Context Lens can ingest it.
 */
export function extractTakeaways(title: string, body: string): string[] {
  const raw = `${title}. ${body}`
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 24 && s.length <= 210);
  const scored = raw.map((sentence) => {
    let score = 0;
    if (/\b(?:ask|question|confirm|agree|lock|before|instead|actually|trap|lesson|tip|never|always)\b/i.test(sentence))
      score += 3;
    if (/\b(?:client|founder|owner|committee|deadline|scope|files?|copy|photos?|revision|approval|whatsapp|phase)\b/i.test(sentence))
      score += 2;
    if (sentence.includes("?")) score += 2;
    return { sentence, score };
  });
  const top = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.sentence);
  return top.length ? top : [body.trim().slice(0, 160)];
}

export const SEED_THREADS: CommonsThread[] = [
  {
    id: "th-uber-laundry",
    group: "apps-mvps",
    title:
      "Every second founder in Pune/Bengaluru starts WhatsApp with 'build an app like Uber by Friday' — how do you reply without killing the deal?",
    author: "rohan_dev",
    role: "Mobile builder · Bengaluru",
    body: "Got another laundry pickup founder message this morning asking for an Uber-like app in 5 days, plus maybe UPI payments. Earlier I used to write a huge paragraph explaining why live GPS + driver apps take months and they'd just ghost. Now I don't argue — I just send back 3 multiple-choice questions: (A) 5-screen Android prototype with manual WhatsApp dispatch by Friday, or (B) full multi-role build over 6 weeks. Works almost every time because they realize they only wanted the category shorthand, not live satellite routing in week 1.",
    takeaways: [
      "Founders use 'like Uber/Swiggy' as category shorthand rather than a literal live-dispatch spec.",
      "Reply with a concrete Phase-1 vs Phase-2 choice instead of lecturing on engineering timelines.",
      "Isolate builder suggestions in multi-person WhatsApp threads before confirming scope.",
    ],
    sampleRequest:
      "[10:12 AM] Rohan (Client): Hi bhai, need a modern clean app like Uber for my laundry pickup startup in Pune. Need it live by Friday asap. Could you do UPI payments too?\n[10:14 AM] Dev (You): For Friday we'd probably only manage a simple landing page with a WhatsApp booking button.\n[10:15 AM] Rohan (Client): Actually make it 5 screens max, skip iOS for now, Android only. Let me know fast!",
    createdAt: "2h ago",
    votes: 48,
    comments: [
      {
        id: "c-1",
        author: "meera_pm",
        role: "Product engineer · Mumbai",
        body: "100% this. Also always ask who operates the admin side. Founders picture the customer app and forget someone has to mark orders 'Picked up' and 'Delivered' on a dashboard.",
        createdAt: "1h ago",
        votes: 19,
      },
      {
        id: "c-2",
        author: "karthik_flutter",
        role: "Freelance Flutter dev · Hyderabad",
        body: "Asking 'Android only or App Store review too?' immediately wakes them up to Apple review delays when they ask for a Friday launch.",
        createdAt: "42m ago",
        votes: 11,
      },
    ],
  },
  {
    id: "th-clinic-copy",
    group: "web-stores",
    title:
      "Clinic and bakery owners always say 'simple 4-page site' and then take 3 weeks to send a single photo",
    author: "ananya_web",
    role: "Frontend freelancer · Pune",
    body: "Finished a Bengaluru dental clinic layout in 3 days and then waited 19 days for doctor bios and real clinic photos because we never wrote down who supplies copy and photography. Now I always put 'Client provides' at the top of my checklist and tie the launch clock to 'X days after final photos + text land in Drive'. Also explicitly writing 'No online booking, no payment gateway' saved me from 2 surprise WhatsApp asks right before launch.",
    takeaways: [
      "Separate 'Client provides' (copy, bios, real photos, domain) as a visible blocker track.",
      "Tie launch dates to asset handoff rather than kickoff day.",
      "Explicitly record exclusions like 'No online booking or payment gateway' so they stay out of v1.",
    ],
    sampleRequest:
      "We run a small dental clinic in Bengaluru and need a 4-page website: Home, Services, Doctors, Contact. No online booking and no payment gateway needed. We will share doctor photos and clinic details by Monday. Also maybe we could add a blog in phase 2 later, not sure yet.",
    createdAt: "5h ago",
    votes: 39,
    comments: [
      {
        id: "c-3",
        author: "dev_studio_jaipur",
        role: "Web studio · Jaipur",
        body: "Biggest unlock for local businesses: ask 'Do you already own the domain or should we set it up under your email?' Otherwise launch day turns into a registrar password hunt.",
        createdAt: "3h ago",
        votes: 14,
      },
    ],
  },
  {
    id: "th-reels-pilot",
    group: "design-media",
    title:
      "Video editors: NEVER edit all 20 reels before getting sign-off on Reel 1",
    author: "kabir_cuts",
    role: "Short-form video editor · Delhi",
    body: "Learned this the hard way on a creator batch. They said 'clean modern reels, raw footage on Drive' so I edited 8 clips with minimal subtitles. Turns out their mental picture of 'clean' was heavy kinetic Alex Hormozi captions + SFX every 2 seconds. Now I lock a 1-reel pilot first, ask specifically about subtitle style + music copyright + editable project files, and cap revisions per clip before touching reels 2 to 20.",
    takeaways: [
      "Approve one pilot reel style before batching remaining clips.",
      "Explicitly confirm caption treatment, copyright-safe audio, and whether editable project files are included.",
      "Lock a per-reel revision cap upfront.",
    ],
    sampleRequest:
      "Looking for an editor for 20 Instagram reels. Please send the first draft of reel 1 by Friday so we can review the style, final delivery of all 20 reels is 15 March. Raw footage is on Google Drive already. Please don't use copyrighted music.",
    createdAt: "9h ago",
    votes: 63,
    comments: [
      {
        id: "c-4",
        author: "sanya_motion",
        role: "Motion designer · Noida",
        body: "Same for print posters + reels combos! Always confirm CMYK print bleed and whether they expect Figma/After Effects source files or just final MP4 + PDF.",
        createdAt: "6h ago",
        votes: 22,
      },
    ],
  },
  {
    id: "th-campus-fest",
    group: "campus-clubs",
    title:
      "Running tech/design for a college fest? Pin ONE approver in the WhatsApp group or you'll redesign the poster 7 times",
    author: "iitp_techlead",
    role: "Campus fest tech lead · IIT Patna",
    body: "Every fest season the cultural secretary, sponsorship head, and PR lead all drop contradicting edits in the same group chat 24 hours before print. Before we touch Figma or code now, we ask two things: (1) Who gives the final yes? (2) If it's a registration site, are we doing free/manual UPI screenshot verification so we don't get stuck in payment gateway KYC?",
    takeaways: [
      "Designate a single named approver inside multi-stakeholder campus WhatsApp groups.",
      "For student fest portals, avoid automated payment gateway KYC bottlenecks unless already approved.",
      "Keep event media deliverables (reels + print posters) scoped separately from portal software.",
    ],
    sampleRequest:
      "Hey! We need 3 Instagram promo reels (30 seconds each) and 1 A3 print poster for our IIT Patna annual tech fest Celesta. Final files needed by 18 October. Student club collab, we will share the official logo and brand colors tomorrow. Please don't use copyrighted music.",
    createdAt: "1d ago",
    votes: 54,
    comments: [
      {
        id: "c-5",
        author: "aditya_fest",
        role: "Club designer · NIT Trichy",
        body: "Also ask when sponsor logos are final! 90% of late poster re-exports happen because a last-minute sponsor logo arrives at midnight.",
        createdAt: "18h ago",
        votes: 17,
      },
    ],
  },
  {
    id: "th-open-arch",
    group: "open-briefs",
    title:
      "Open Brief: 4-page architecture studio portfolio (photos & copy ready, looking for a clean frontend partner)",
    author: "atelier_ahmedabad",
    role: "Client · Architecture Studio, Ahmedabad",
    body: "We are a small architectural practice in Ahmedabad looking for a developer who cares about typography and clean grids. Confirmed scope: 4 pages (Home, Projects, About, Contact). No blog, no CMS, no e-commerce needed. High-res photography and project write-ups are already organized. Open decisions we'd love to align on together: whether Projects should filter by residential/commercial and our target launch window next month. Drop a comment if you'd like to collaborate.",
    takeaways: [
      "Confirmed 4-page static architecture portfolio with zero CMS or e-commerce overhead.",
      "All photography and project write-ups are already prepared by the client.",
      "Only open questions: project filtering and exact launch window next month.",
    ],
    sampleRequest:
      "We need a simple portfolio website for our architecture studio in Ahmedabad. 4 pages: Home, Projects, About, Contact. No blog or e-commerce needed. We already have final photography and project descriptions ready. Looking to launch next month.",
    createdAt: "1d ago",
    votes: 31,
    comments: [
      {
        id: "c-6",
        author: "neha_ui",
        role: "Frontend engineer · Kolkata",
        body: "Super refreshing to see a brief where photography is actually ready! Quick scope question: do individual project pages need full-screen image galleries or a clean editorial scroll?",
        createdAt: "16h ago",
        votes: 9,
      },
    ],
  },
  {
    id: "th-open-podcast",
    group: "open-briefs",
    title:
      "Open Brief: 6-episode student founder podcast — audio cleanup + 2 vertical highlight clips each",
    author: "ecell_media",
    role: "Client · Campus Entrepreneurship Cell",
    body: "We already recorded 6 founder interviews (clean dual-mic audio + 1080p video on Google Drive). Looking for an editor to help assemble clean 25-minute episodes plus 2 short vertical clips per episode for Instagram. Not included: recording, guest booking, or custom music composition. We still need to decide subtitle language (English vs Hinglish) and per-episode review turnaround.",
    takeaways: [
      "6 recorded episodes ready on Drive; deliverable is 6 full edits plus 12 vertical clips.",
      "Explicit exclusions: recording, guest outreach, and custom music.",
      "Open decisions: English vs Hinglish subtitles and turnaround per episode.",
    ],
    sampleRequest:
      "We recorded 6 episodes of our campus founder podcast and need clean audio/video edits plus 2 vertical highlight clips per episode. Raw footage is already on Google Drive. No custom music needed, use royalty-free intro. First episode draft needed in 10 days.",
    createdAt: "2d ago",
    votes: 27,
    comments: [],
  },
];

export function loadThreads(): CommonsThread[] {
  if (typeof window === "undefined") return SEED_THREADS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED_THREADS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SEED_THREADS;
    const valid = parsed.filter(
      (t): t is CommonsThread =>
        t && typeof t.id === "string" && typeof t.title === "string",
    );
    return valid.length ? valid : SEED_THREADS;
  } catch {
    return SEED_THREADS;
  }
}

export function saveThreads(threads: CommonsThread[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(threads));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function createThread(input: {
  group: CommonsGroup;
  title: string;
  author: string;
  role: string;
  body: string;
  sampleRequest?: string;
  maskMoney?: boolean;
}): CommonsThread[] {
  const cleanTitle = input.maskMoney ? maskAmounts(input.title.trim()) : input.title.trim();
  const cleanBody = input.maskMoney ? maskAmounts(input.body.trim()) : input.body.trim();
  const cleanSample = input.sampleRequest?.trim()
    ? input.maskMoney
      ? maskAmounts(input.sampleRequest.trim())
      : input.sampleRequest.trim()
    : undefined;
  const thread: CommonsThread = {
    id: "th_" + Date.now().toString(36),
    group: input.group,
    title: cleanTitle,
    author: input.author.trim() || "community_member",
    role: input.role.trim() || "Builder",
    body: cleanBody,
    takeaways: extractTakeaways(cleanTitle, cleanBody),
    sampleRequest: cleanSample,
    createdAt: "just now",
    votes: 1,
    comments: [],
  };
  const next = [thread, ...loadThreads()];
  saveThreads(next);
  return next;
}

export function addComment(
  threadId: string,
  input: { author: string; role: string; body: string },
): CommonsThread[] {
  const current = loadThreads();
  const comment: CommonsComment = {
    id: "cm_" + Date.now().toString(36),
    author: input.author.trim() || "builder",
    role: input.role.trim() || "Community member",
    body: input.body.trim(),
    createdAt: "just now",
    votes: 1,
  };
  const next = current.map((t) =>
    t.id === threadId ? { ...t, comments: [...t.comments, comment] } : t,
  );
  saveThreads(next);
  return next;
}

export function toggleVote(threadId: string, delta: 1 | -1): CommonsThread[] {
  const next = loadThreads().map((t) =>
    t.id === threadId ? { ...t, votes: Math.max(0, t.votes + delta) } : t,
  );
  saveThreads(next);
  return next;
}

/**
 * Matches relevant Commons threads for a given client request & archetype so
 * BriefReady Studio can ingest real community wisdom per client!
 */
export function matchCommonsForRequest(
  requestText: string,
  archetype: string,
  threads: CommonsThread[] = SEED_THREADS,
): CommonsThread[] {
  const groupPreference: Record<string, CommonsGroup[]> = {
    "product-app": ["apps-mvps", "open-briefs"],
    website: ["web-stores", "open-briefs"],
    "video-media": ["design-media", "campus-clubs", "open-briefs"],
    "brand-print": ["design-media", "campus-clubs"],
    "campus-event": ["campus-clubs", "design-media"],
    general: ["web-stores", "apps-mvps", "design-media"],
  };
  const preferred = new Set(groupPreference[archetype] ?? ["web-stores"]);
  const words = new Set(
    requestText
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4),
  );

  return [...threads]
    .map((t) => {
      let score = preferred.has(t.group) ? 5 : 0;
      const hay = `${t.title} ${t.body} ${t.takeaways.join(" ")}`.toLowerCase();
      for (const w of words) {
        if (hay.includes(w)) score += 1;
      }
      return { thread: t, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.thread);
}
