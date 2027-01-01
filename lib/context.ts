import type { Review } from "./contract";
import type { Item } from "./state";
import { openConflict } from "./output";

export type ArchetypeId =
  | "video-media"
  | "brand-print"
  | "product-app"
  | "website"
  | "campus-event"
  | "general";

export type ContextLens = {
  archetype: ArchetypeId;
  archetypeLabel: string;
  project: {
    heading: string;
    summary: string;
    v1Baseline: string[];
    hiddenTraps: string[];
  };
  audience: {
    heading: string;
    summary: string;
    surfaces: string[];
    constraints: string[];
  };
  mindset: {
    heading: string;
    summary: string;
    framingAdvice: string;
  };
};

export type RiskEstimate = {
  minDays: number;
  maxDays: number;
  tier: "High" | "Medium" | "Low";
  downstreamNote: string;
};

/**
 * Deliverable-first domain classification so creative/media requests mentioning
 * an event or fest never collapse into a software/web-portal template.
 */
export function detectArchetype(text: string): ArchetypeId {
  const clean = text.toLowerCase();
  const hasVideo =
    /\b(?:reels?|videos?|youtube|shorts?|editing|editor|footage|captions?|subtitles?|motion graphics?|promo video|podcast)\b|रील|वीडियो/i.test(
      clean,
    );
  const hasBrandPrint =
    /\b(?:logos?|posters?|flyers?|brochures?|banners?|brand(?:ing| identity)?|packaging|menu design|illustration|a[34]\s+print|visiting card)\b|लोगो|पोस्टर/i.test(
      clean,
    );
  const hasApp =
    /\b(?:mobile app|android|ios|iphone|flutter|react native|marketplace|app like|delivery app|booking app|cab|laundry pickup|live tracking|gps|uber|swiggy|zomato)\b|मोबाइल ऐप|ऐप/i.test(
      clean,
    );
  const hasWeb =
    /\b(?:website|web ?site|web ?app|landing page|portfolio|e-?commerce|shopify|wordpress|online store|\d+[- ]pages?|contact form|portal|dashboard)\b|वेबसाइट/i.test(
      clean,
    );
  const hasCampusPortal =
    /\b(?:rsvp|check[- ]?in|attendance|(?:fest|campus|college|club)\b.{0,30}\b(?:portal|site|website|registrations?|app|tool))\b|उपस्थिति/i.test(
      clean,
    );

  // Explicit media/design deliverables take priority over event context words.
  if (hasVideo && !hasApp && !hasWeb) return "video-media";
  if (hasBrandPrint && !hasApp && !hasWeb) return "brand-print";
  if (hasCampusPortal) return "campus-event";
  if (hasApp) return "product-app";
  if (hasWeb) return "website";
  if (hasVideo) return "video-media";
  if (hasBrandPrint) return "brand-print";
  return "general";
}

export function inferContext(review: Review): ContextLens {
  const clientLines = review.spans
    .filter((s) => s.speaker === "client")
    .map((s) => review.text.slice(s.start, s.end))
    .join(" ");
  const sample = clientLines || review.text;
  const archetype = detectArchetype(sample);
  const hasNamedComparison =
    /\b(?:like|similar to|jaisa)\s+(?:uber|swiggy|zomato|amazon|airbnb|flipkart|ola|netflix|instagram)\b/i.test(
      sample,
    );
  const hasNoBudget =
    /\b(?:no paid budget|student club|volunteer|unpaid|collab|non-?profit)\b/i.test(
      sample,
    );
  const hasUrgency = /\b(?:asap|urgent|quickly|jaldi|fast|by friday|tomorrow)\b/i.test(
    sample,
  );

  switch (archetype) {
    case "video-media":
      return {
        archetype,
        archetypeLabel: "Video & Short-Form Media",
        project: {
          heading: "Short-form video & creative production",
          summary:
            "Effort scales nonlinearly with edit style (simple cuts vs kinetic captions, sound design, and color grade) and per-clip revision limits.",
          v1Baseline: [
            "Locked clip count, target aspect ratio (9:16), and duration cap",
            "One pilot edit approved before batching remaining clips",
            "Rendered export files only unless editable project files are scoped",
          ],
          hiddenTraps: [
            "Unbounded music/SFX licensing or copyrighted audio swaps",
            "Late raw-footage handoff shrinking the editing window",
            "Per-reel revision loops multiplying total turnaround time",
          ],
        },
        audience: {
          heading: "Social viewers scrolling on mobile with sound-off defaults",
          summary:
            "Short-form audiences drop in the first 2 seconds; caption legibility, safe margins, and pacing matter more than raw effects.",
          surfaces: ["Instagram Reels / Shorts (9:16 vertical)", "WhatsApp / event promo shares"],
          constraints: [
            "Safe-zone framing away from platform UI overlays",
            "Copyright-cleared music and clean export bitrate",
          ],
        },
        mindset: {
          heading: hasNoBudget
            ? "Student / community organizer balancing speed and team sign-offs"
            : "Creator or brand team optimizing for repeatable output",
          summary: hasNoBudget
            ? "Expects clear asset handoff and fixed event deadlines rather than commercial billing discussions."
            : "Pictures a polished reference feed in their head; responds fastest when shown concrete style tiers (clean captions vs motion-heavy).",
          framingAdvice:
            "Lock one pilot clip style and a strict revision cap per asset before starting batch edits.",
        },
      };

    case "brand-print":
      return {
        archetype,
        archetypeLabel: "Brand Identity & Print Design",
        project: {
          heading: "Visual identity, logo, or print collateral",
          summary:
            "Scope shifts sharply between a single print-ready deliverable and an open-ended brand system with source files and multiple format adaptations.",
          v1Baseline: [
            "Exact deliverable list, dimensions (A3/A4/social), and print bleed specs",
            "Two distinct visual directions before refining one",
            "Final export formats (PDF/PNG/SVG) explicitly separated from source files",
          ],
          hiddenTraps: [
            "Unstated source file handover (Figma/AI/PSD)",
            "Missing brand assets, copy, or sponsor logos delaying print deadlines",
            "Committee feedback triggering full direction restarts",
          ],
        },
        audience: {
          heading: "Physical print viewers and quick-scan digital audiences",
          summary:
            "Print collateral cannot be hotfixed after pressing; readability at viewing distance and accurate color/bleed specs are non-negotiable.",
          surfaces: ["CMYK print-ready PDF (300 DPI + bleed)", "Digital social preview"],
          constraints: [
            "Single final copy sign-off before print export",
            "Clear ownership of photos, logos, and sponsor badges",
          ],
        },
        mindset: {
          heading: "Visual buyer deciding by reaction rather than spec",
          summary:
            "Non-designers struggle to describe visual style abstractly ('modern', 'clean') but decide immediately when shown concrete contrasts.",
          framingAdvice:
            "Offer two concrete visual poles and confirm whether editable source files are part of handover.",
        },
      };

    case "product-app":
      return {
        archetype,
        archetypeLabel: "Product & Multi-Role App",
        project: {
          heading: "Interactive mobile or multi-role application",
          summary:
            "Hidden effort lives in user roles (customer vs operator vs admin), platform count (Android vs iOS), real-time state, and third-party APIs.",
          v1Baseline: [
            "Single primary platform (Android or mobile web) and fixed screen budget",
            "Manual status transitions before live GPS or automated dispatch",
            "Minimal authentication without paid OTP/SMS or complex billing",
          ],
          hiddenTraps: [
            "App store review lead times colliding with tight launch dates",
            "Third-party costs (Maps, SMS OTP, payment gateway KYC)",
            "Implicit admin portal required to manage live orders",
          ],
        },
        audience: {
          heading: "End users on mobile phones plus an operations/admin operator",
          summary:
            "Field and consumer workflows fail if the operator has no clean way to view, confirm, or update requests.",
          surfaces: ["Android / mobile-first viewport", "Lightweight operations table"],
          constraints: [
            "Resilient on mid-range phones and variable mobile networks",
            "Clear separation between Phase 1 core flow and Phase 2 automation",
          ],
        },
        mindset: {
          heading: hasNamedComparison
            ? "Early-stage founder anchoring to consumer super-apps"
            : "Product owner prioritizing speed to first launch",
          summary: hasNamedComparison
            ? "Uses a familiar benchmark ('like Uber') as shorthand for the category, while expecting startup MVP speed and budget."
            : "Focuses on the headline user journey first and assumes supporting admin, auth, and store publishing are included.",
          framingAdvice:
            "Force an explicit Phase 1 vs Phase 2 boundary choice—never let a consumer benchmark stand in for a screen list.",
        },
      };

    case "campus-event":
      return {
        archetype,
        archetypeLabel: "Campus Event & Registration Tool",
        project: {
          heading: "Student fest or event coordination build",
          summary:
            "Real risk is event-day reliability and unclear volunteer ownership—especially around registration caps, entry check-in, and schedule edits.",
          v1Baseline: [
            "Event info + schedule + lightweight registration capture",
            "Zero-KYC fee collection (free or manual UPI UTR verification)",
            "Single named coordinator responsible for final event data",
          ],
          hiddenTraps: [
            "Payment gateway KYC timelines blocking fest launch",
            "Last-minute schedule/room changes without an assigned editor",
            "Event-day QR check-in expected without offline resilience",
          ],
        },
        audience: {
          heading: "Students on phones and volunteer coordinators at the venue",
          summary:
            "Traffic spikes right before registration deadlines and on event morning over crowded campus Wi-Fi and mobile data.",
          surfaces: ["Mobile web (instant WhatsApp link open)", "Simple organizer export view"],
          constraints: [
            "Fast load under campus network congestion",
            "Zero external gateway paperwork unless already approved",
          ],
        },
        mindset: {
          heading: "Student committee working against an immovable event date",
          summary:
            "Multiple coordinators may drop conflicting requests in one WhatsApp group; the calendar date never moves, so scope must flex.",
          framingAdvice:
            "Pin one decision-maker and lock which modules must be live before registrations open.",
        },
      };

    case "website":
      return {
        archetype,
        archetypeLabel: "Business & Portfolio Website",
        project: {
          heading: "Informational or commercial website",
          summary:
            "The biggest fork is static showcase vs transactional workflows (forms, CMS editing, online booking, or payment checkout).",
          v1Baseline: [
            "Named page list, responsive layout, and one clear contact path",
            "Client supplies final text, logo, and authentic photos before build",
            "Domain, hosting account, and launch ownership explicitly assigned",
          ],
          hiddenTraps: [
            "Waiting weeks for client copy and photography after layout is ready",
            "Unquoted CMS / self-editing admin panels assumed as standard",
            "Domain DNS, SSL, and ongoing maintenance treated as free extras",
          ],
        },
        audience: {
          heading: "Prospective customers checking credibility on mobile first",
          summary:
            "Visitors arrive from WhatsApp links, Maps, or search to verify trust, services, and how to contact or visit.",
          surfaces: ["Mobile browser (primary)", "Desktop showcase"],
          constraints: [
            "Clear primary action above the fold (call, WhatsApp, or enquiry)",
            "Fast load with real photography rather than generic stock filler",
          ],
        },
        mindset: {
          heading: hasUrgency
            ? "Owner wanting a fast turnkey launch with minimal technical back-and-forth"
            : "Business owner seeking a trustworthy online presence",
          summary:
            "Thinks in outcomes ('look credible and get enquiries'), not technical milestones like DNS, copywriting, or CMS maintenance.",
          framingAdvice:
            "Present crisp included vs excluded boundaries and confirm who supplies copy and photos before quoting a launch date.",
        },
      };

    default:
      return {
        archetype,
        archetypeLabel: "Custom Client Project",
        project: {
          heading: "General service or multi-deliverable brief",
          summary:
            "Without a fixed template, alignment depends on locking the concrete output artifact, client inputs, and exact sign-off condition.",
          v1Baseline: [
            "Exact finished deliverable format and quantity",
            "Explicit list of client-supplied inputs and access",
            "Single approval owner and clear handover definition",
          ],
          hiddenTraps: [
            "Ambiguous definition of 'finished' causing open-ended tweaks",
            "Missing prerequisite access or source material stalling start date",
            "Implicit post-delivery support not separated from core scope",
          ],
        },
        audience: {
          heading: "Primary stakeholders reviewing and using the final deliverable",
          summary:
            "Clarifying who evaluates the output prevents late surprises when an uninvolved reviewer steps in at handover.",
          surfaces: ["Primary delivery format specified by client"],
          constraints: [
            "Clear handoff milestone and feedback window",
            "Explicit non-goals for anything outside the stated ask",
          ],
        },
        mindset: {
          heading: "Busy requester sharing high-level intent over chat or email",
          summary:
            "Wants fast momentum and prefers reacting to 2–3 structured choices over writing a formal specification document.",
          framingAdvice:
            "Keep clarification messages under 5 multiple-choice decisions ranked by scope impact.",
        },
      };
  }
}

/**
 * Estimates effort-day swing between Floor (Lean) and Ceiling (Ambitious)
 * readings for an open item so freelancers can gauge private rework exposure.
 */
export function estimateItemRisk(item: Item): RiskEstimate {
  if (openConflict(item)) {
    return {
      minDays: 3,
      maxDays: 10,
      tier: "High",
      downstreamNote: "Resolves core scope vs deadline/budget collision first",
    };
  }
  const key = (item.id + " " + item.topic).toLowerCase();
  if (/\b(?:goal|deliverable|features|attendance|platform)\b/.test(key)) {
    return {
      minDays: 2,
      maxDays: 8,
      tier: "High",
      downstreamNote: "Unlocks downstream architecture, testing, and handover choices",
    };
  }
  if (/\b(?:pages|size|quantity|deadline|budget|handoff|design files)\b/.test(key)) {
    return {
      minDays: 1,
      maxDays: 4,
      tier: "Medium",
      downstreamNote: "Sets production volume and schedule buffer",
    };
  }
  if (/\b(?:content|copy|hosting|style|languages)\b/.test(key)) {
    return {
      minDays: 1,
      maxDays: 3,
      tier: "Medium",
      downstreamNote: "Prevents mid-build stalls waiting on assets or visual resets",
    };
  }
  return {
    minDays: 0.5,
    maxDays: 2,
    tier: "Low",
    downstreamNote: "Protects final sign-off and revision boundaries",
  };
}
