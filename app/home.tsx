"use client";

import Link from "next/link";
import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Copy,
  CornerDownLeft,
  Eraser,
  FileText,
  Loader2,
  Lock,
  MessageSquareText,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { examples } from "@/lib/examples";
import { speakers, split } from "@/lib/split";
import { getReview } from "@/lib/engine";
import { mask } from "@/lib/input";
import { copied, questions, restore, start, type State } from "@/lib/state";
import { copy, formats } from "@/lib/output";
import { saveToArchive } from "@/lib/workspace";
import { SEED_THREADS } from "@/lib/commons";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Brief, ReviewScreen } from "./review";
import { Questions } from "./questions";
import { confirmLeave, dirtyEditor, returnOffset } from "./editor";

const key = "briefready.v1";
const draftKey = key + ".draft";
const tabs = ["Review", "Brief", "Checklist", "Questions"];

const STAGE_DEMOS = [
  {
    id: "clash",
    tab: "Hinglish clash",
    channel: "WhatsApp thread",
    message:
      "[10:12 AM] Rohan (Client): Hi bhai, need a modern clean app like Uber for my laundry pickup startup in Pune. Need it live by Friday asap. Budget around 8000 rupees max maybe, could you do UPI payments too?\n[10:14 AM] Dev (You): For Friday we'd probably only manage a simple landing page with a WhatsApp booking button.\n[10:15 AM] Rohan (Client): Actually make it 5 screens max, skip iOS for now, Android only.",
    highlights: [
      {
        id: "S1",
        text: "need a modern clean app like Uber for my laundry pickup startup in Pune.",
        vague: "modern clean",
      },
      {
        id: "S4",
        text: "For Friday we'd probably only manage a simple landing page…",
        muted: true,
      },
      {
        id: "S5",
        text: "5 screens max, skip iOS for now, Android only.",
      },
    ],
    outputs: [
      {
        variant: "verified" as const,
        tag: "Confirmed",
        spanIds: ["S5"],
        text: "Android only, 5 screens max, iOS excluded [S5]",
      },
      {
        variant: "warning" as const,
        tag: "Clash",
        spanIds: ["S1"],
        text: "Uber-like app [S1] collides with by Friday asap [S2]",
      },
      {
        variant: "signal" as const,
        tag: "Ask first",
        spanIds: ["S1", "S5"],
        text: "Launch a 5-screen Android pilot by Friday, or move the date?",
      },
    ],
  },
  {
    id: "clinic",
    tab: "Dental clinic",
    channel: "Client email",
    message:
      "We run a small dental clinic in Bengaluru and need a 4-page website: Home, Services, Doctors, Contact. No online booking and no payment gateway needed. Could you do this for ₹25,000? Also maybe we could add a blog in phase 2 later.",
    highlights: [
      {
        id: "S1",
        text: "4-page website: Home, Services, Doctors, Contact.",
      },
      {
        id: "S2",
        text: "No online booking and no payment gateway needed.",
      },
      {
        id: "S3",
        text: "Could you do this for ₹25,000?",
        vague: "question, not confirmed",
      },
    ],
    outputs: [
      {
        variant: "verified" as const,
        tag: "Confirmed",
        spanIds: ["S1"],
        text: "4 pages: Home, Services, Doctors, Contact [S1]",
      },
      {
        variant: "decision" as const,
        tag: "Excluded",
        spanIds: ["S2"],
        text: "Online booking and payment gateway excluded [S2]",
      },
      {
        variant: "warning" as const,
        tag: "Unclear",
        spanIds: ["S3"],
        text: "Budget asked as question [S3]; Phase 2 blog tentative",
      },
    ],
  },
  {
    id: "fest",
    tab: "Fest reels",
    channel: "Student club brief",
    message:
      "Hey! We need 3 Instagram promo reels (30 seconds each) and 1 A3 print poster for our IIT Patna annual tech fest Celesta. Final files needed by 18 October. We will share the official logo and brand colors tomorrow. Please don't use copyrighted music.",
    highlights: [
      {
        id: "S1",
        text: "3 Instagram promo reels (30 seconds each) and 1 A3 print poster",
      },
      {
        id: "S2",
        text: "Final files needed by 18 October.",
      },
      {
        id: "S3",
        text: "Please don't use copyrighted music.",
      },
    ],
    outputs: [
      {
        variant: "verified" as const,
        tag: "Confirmed",
        spanIds: ["S1", "S2"],
        text: "3 reels (30s) + 1 A3 poster, due 18 October [S1, S2]",
      },
      {
        variant: "verified" as const,
        tag: "Client input",
        spanIds: ["S2"],
        text: "Official logo and brand colors tomorrow",
      },
      {
        variant: "secondary" as const,
        tag: "Missing",
        spanIds: ["S3"],
        text: "Caption treatment, editable source files, and final approver",
      },
    ],
  },
] as const;

function historyTab() {
  const name = window.history.state?.briefTab;
  return tabs.includes(name) ? name : "Review";
}

function replaceTab(briefTab: string, y = 0) {
  window.history.replaceState(
    { briefTab, y, position: window.history.state?.position ?? 0 },
    "",
  );
}

function visit(name: string) {
  replaceTab(window.history.state?.briefTab ?? "Start", window.scrollY);
  const position = window.history.state.position + 1;
  window.history.pushState({ briefTab: name, y: 0, position }, "");
  return position;
}

function Start({
  open,
  input,
  setInput,
  privacy,
}: {
  privacy: ReactNode;
  open: (s: State) => void;
  input: string;
  setInput: (value: string) => void;
}) {
  const [client, setClient] = useState("");
  const [demoId, setDemoId] =
    useState<(typeof STAGE_DEMOS)[number]["id"]>("clash");
  const [linkedSpans, setLinkedSpans] = useState<readonly string[]>([]);
  const names = speakers(input);
  const [hide, setHide] = useState(true);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const demo = STAGE_DEMOS.find((d) => d.id === demoId) ?? STAGE_DEMOS[0];

  const trimmed = input.trim();
  const scanned = trimmed ? split(input) : null;
  if (scanned && names.length && client) scanned.identify(client);
  const scannedSpans = scanned ? scanned.spans : [];
  const clientSpanCount = scannedSpans.filter(
    (sp) => sp.speaker === "client",
  ).length;
  const builderSpanCount = scannedSpans.filter(
    (sp) => sp.speaker === "builder",
  ).length;
  const maskedPreview = trimmed && hide ? mask(input) : input;
  const maskedContacts =
    trimmed && hide
      ? Math.max(
          0,
          (maskedPreview.match(/\[(?:email|phone)\]/g)?.length ?? 0) -
            (input.match(/\[(?:email|phone)\]/g)?.length ?? 0),
        )
      : 0;

  useEffect(() => {
    if (!loading) return;
    const timer = window.setTimeout(() => setSlow(true), 4000);
    return () => window.clearTimeout(timer);
  }, [loading]);

  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const [error, setError] = useState("");

  async function submit() {
    const text = hide ? mask(input) : input;
    setInput(text);
    setSlow(false);
    setLoading(true);
    setError("");
    try {
      const review = await getReview(text, names.length ? client : undefined);
      if (active.current) open(start(review));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "We couldn’t review this message. Your text is still here.",
      );
      setLoading(false);
    }
  }

  return (
    <div className="w-full">
      {/* Daylight Editorial Masthead + Living Unified Proof Desk */}
      <section
        className="editorial-paper border-b border-border"
        aria-label="BriefReady live proof desk"
      >
        <div className="mx-auto max-w-6xl px-4 pt-10 pb-14 sm:px-6 sm:pt-14 sm:pb-20">
          {/* Centered Editorial Masthead */}
          <div className="mx-auto max-w-3xl text-center">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              <span className="size-1.5 rounded-[1px] bg-brand" aria-hidden="true" />
              Proofreader Engine · Local-First · Zero Invented Facts
            </p>

            <h1 className="mt-4 font-serif text-4xl leading-[1.06] tracking-[-0.02em] text-foreground sm:text-5xl lg:text-[4.15rem]">
              Every client brief,{" "}
              <span className="relative inline-block">
                <span className="relative z-10">verified</span>
                {/* Intentional hand-drawn vermilion red proofreader stroke */}
                <svg
                  viewBox="0 0 210 16"
                  fill="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1 left-0 h-3 w-full text-brand"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M3 11.5C42 4.5 112 3.8 206 9.2"
                    stroke="currentColor"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M16 14.2C74 10.6 140 10.8 194 12.6"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    opacity="0.55"
                  />
                </svg>
              </span>{" "}
              to the quote.
            </h1>

            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[17px]">
              Paste a messy WhatsApp chat, email, or rough brief. Separate exact
              client commitments from vague wording, scope clashes, and missing
              decisions.
            </p>
          </div>

          {/* Unified Living Proof Desk (ONE cohesive architectural instrument) */}
          <div className="mx-auto mt-9 max-w-5xl overflow-hidden rounded-2xl border border-[#DAD2C5] bg-card shadow-[0_24px_64px_-28px_rgba(22,20,18,0.16)] sm:mt-11">
            {/* Desk Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-[#F2EEE6] px-4 py-2.5 sm:px-5">
              <div
                className="flex flex-wrap items-center gap-1"
                role="tablist"
                aria-label="Sample scenarios"
              >
                <span className="mr-1.5 hidden font-mono text-[11px] font-medium text-muted-foreground sm:inline">
                  Try:
                </span>
                {STAGE_DEMOS.map((d) => {
                  const selected = demoId === d.id && !trimmed;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        setDemoId(d.id);
                        setLinkedSpans([]);
                      }}
                      className={cn(
                        "relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                        selected
                          ? "bg-card text-foreground shadow-2xs ring-1 ring-border"
                          : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
                      )}
                    >
                      {d.tab}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {trimmed ? (
                  <>
                    <div
                      className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-muted-foreground"
                      aria-live="polite"
                    >
                      <span className="inline-flex items-center gap-1 text-foreground">
                        <FileText className="size-3 text-brand" />
                        {clientSpanCount} client{" "}
                        {clientSpanCount === 1 ? "span" : "spans"}
                      </span>
                      {builderSpanCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[#9A4A0A]">
                          <ShieldAlert className="size-3" />
                          {builderSpanCount} builder isolated
                        </span>
                      )}
                      {maskedContacts > 0 && (
                        <span className="inline-flex items-center gap-1 text-[#166549]">
                          <Lock className="size-3" />
                          {maskedContacts} masked
                        </span>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setInput("");
                        setClient("");
                      }}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <Eraser data-icon="inline-start" />
                      Clear
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      setInput(demo.message);
                      toast.success(`Loaded "${demo.tab}" into Proof Desk`);
                    }}
                    className="border-[#D2C9BA] bg-card text-foreground hover:border-brand hover:bg-brand hover:text-white"
                  >
                    <CornerDownLeft data-icon="inline-start" />
                    Load into box
                  </Button>
                )}
              </div>
            </div>

            {/* Unified 2-Pane Desk Surface */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left 7 cols: Raw Client Message Composer */}
              <div className="start p-5 sm:p-6 lg:col-span-7">
                <form
                  className="flex h-full flex-col justify-between gap-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit();
                  }}
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label
                        htmlFor="client-message-box"
                        className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                      >
                        Client message
                      </Label>
                      {!trimmed && (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          WhatsApp · Email · Slack · Hinglish
                        </span>
                      )}
                    </div>

                    <Textarea
                      id="client-message-box"
                      rows={7}
                      placeholder="Paste a client WhatsApp chat, email, or rough brief here…"
                      value={input}
                      maxLength={20000}
                      readOnly={loading}
                      className="min-h-[172px] resize-y border-border bg-background/70 font-sans text-sm leading-relaxed focus-visible:bg-card"
                      onChange={(e) => {
                        if (
                          JSON.stringify(speakers(e.target.value)) !==
                          JSON.stringify(names)
                        )
                          setClient("");
                        setInput(e.target.value);
                      }}
                    />
                  </div>

                  {input.length >= 18000 && (
                    <p className="font-mono text-xs tabular-nums text-muted-foreground">
                      {20000 - input.length} characters left
                    </p>
                  )}

                  {names.length > 0 && (
                    <fieldset className="rounded-md border border-border bg-muted/50 p-3">
                      <legend className="px-1 text-xs font-semibold text-foreground">
                        Who is the client?
                      </legend>
                      <div className="mt-2 flex flex-wrap gap-2.5">
                        {names.map((name) => (
                          <label
                            key={name}
                            className={cn(
                              "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
                              name === client
                                ? "border-brand bg-accent text-accent-foreground"
                                : "border-border bg-card text-foreground hover:bg-muted",
                            )}
                          >
                            <input
                              type="radio"
                              name="client"
                              value={name}
                              checked={name === client}
                              onChange={() => setClient(name)}
                              required
                              className="accent-brand"
                            />
                            {name}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="hide-contacts"
                        checked={hide}
                        disabled={loading}
                        onCheckedChange={(v) => setHide(Boolean(v))}
                      />
                      <Label
                        htmlFor="hide-contacts"
                        className="cursor-pointer text-sm font-normal text-muted-foreground"
                      >
                        Hide emails and phone numbers first
                      </Label>
                    </div>

                    <Button
                      type="submit"
                      variant="brand"
                      size="lg"
                      disabled={
                        loading || !input.trim() || (!!names.length && !client)
                      }
                      className="w-full sm:w-auto"
                    >
                      {loading ? (
                        <>
                          <Loader2
                            data-icon="inline-start"
                            className="animate-spin"
                          />
                          Reviewing…
                        </>
                      ) : (
                        <>
                          {error ? "Try again" : "Review request"}
                          <ArrowRight data-icon="inline-end" />
                        </>
                      )}
                    </Button>
                  </div>

                  {error && (
                    <Alert variant="destructive">
                      <AlertTriangle />
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}

                  {loading && slow && (
                    <p
                      role="status"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Still reviewing your message…
                    </p>
                  )}

                  <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
                    {privacy} We don&apos;t store it on a server. Your draft
                    saves locally in this browser before masking.
                  </p>
                </form>
              </div>

              {/* Right 5 cols: Living Proof Margin (Switches dynamically to Live Span X-Ray when typing!) */}
              <aside
                className="flex flex-col justify-between border-t border-border bg-[#FAF7F1] p-5 sm:p-6 lg:col-span-5 lg:border-t-0 lg:border-l"
                aria-label={
                  trimmed
                    ? "Live span pre-scan x-ray"
                    : "Interactive verification preview"
                }
              >
                {trimmed ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        Live Span X-Ray
                      </span>
                      <Badge variant="verified">Pre-scan ready</Badge>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Tokenized locally before AI reads a word. Builder lines
                      stay struck out so they never turn into client promises.
                    </p>
                    <div className="max-h-[250px] divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
                      {scannedSpans.slice(0, 8).map((sp) => {
                        const snippet = input.slice(sp.start, sp.end).trim();
                        const isBuilder = sp.speaker === "builder";
                        return (
                          <div
                            key={sp.id}
                            className={cn(
                              "grid grid-cols-[34px_minmax(0,1fr)] gap-2 px-3 py-2.5 text-xs leading-relaxed",
                              isBuilder
                                ? "bg-muted/40 text-muted-foreground line-through"
                                : "text-foreground",
                            )}
                          >
                            <span className="font-mono font-semibold text-brand">
                              {sp.id}
                            </span>
                            <div className="flex min-w-0 flex-col gap-1">
                              <span className="break-words">{snippet}</span>
                              {isBuilder && (
                                <Badge
                                  variant="secondary"
                                  className="no-underline"
                                >
                                  Builder excluded
                                </Badge>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {scannedSpans.length > 8 && (
                        <div className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                          +{scannedSpans.length - 8} more spans ready
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={demo.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.15 }}
                      className="flex flex-col gap-4"
                    >
                      <div>
                        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                          <span>Proof Margin · {demo.channel}</span>
                          <span className="font-mono font-normal normal-case">
                            hover to trace
                          </span>
                        </div>
                        <div className="divide-y divide-border rounded-lg border border-border bg-card">
                          {demo.highlights.map((h) => {
                            const isLinked = linkedSpans.includes(h.id);
                            const isMuted = "muted" in h && h.muted;
                            return (
                              <div
                                key={h.id}
                                className={cn(
                                  "grid grid-cols-[28px_minmax(0,1fr)] gap-2 px-3 py-2 text-xs leading-relaxed transition-colors",
                                  isMuted
                                    ? "bg-muted/35 text-muted-foreground line-through"
                                    : "text-foreground",
                                  isLinked && "bg-accent",
                                )}
                              >
                                <span className="font-mono font-semibold text-brand">
                                  {h.id}
                                </span>
                                <div className="flex flex-wrap items-baseline gap-1.5">
                                  <span>{h.text}</span>
                                  {"vague" in h && h.vague && (
                                    <Badge variant="warning">{h.vague}</Badge>
                                  )}
                                  {isMuted && (
                                    <Badge
                                      variant="secondary"
                                      className="no-underline"
                                    >
                                      Builder excluded
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                          Verified receipts
                        </div>
                        <div className="flex flex-col gap-1">
                          {demo.outputs.map((o) => {
                            const isActive = o.spanIds.some((id) =>
                              linkedSpans.includes(id),
                            );
                            return (
                              <button
                                key={o.text}
                                type="button"
                                onMouseEnter={() => setLinkedSpans(o.spanIds)}
                                onMouseLeave={() => setLinkedSpans([])}
                                onFocus={() => setLinkedSpans(o.spanIds)}
                                onBlur={() => setLinkedSpans([])}
                                onClick={() => setLinkedSpans(o.spanIds)}
                                className={cn(
                                  "flex items-baseline gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-colors",
                                  isActive
                                    ? "border-brand/40 bg-accent text-foreground"
                                    : "border-transparent bg-card/70 text-foreground/90 hover:border-border hover:bg-card",
                                )}
                              >
                                <Badge variant={o.variant}>{o.tag}</Badge>
                                <span className="leading-snug">{o.text}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                )}
              </aside>
            </div>
          </div>

          {/* Hairline Editorial Quick-Try Ledger Strip */}
          <div className="mx-auto mt-8 max-w-5xl">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Or inspect a complete hand-verified brief
              </span>
              <Link
                href="/briefs"
                className="inline-flex items-center gap-1 text-xs font-semibold text-foreground transition-colors hover:text-brand"
              >
                Open Briefs archive
                <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
            <div className="examples grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card md:grid-cols-3 md:divide-x md:divide-y-0">
              {examples.map(({ name, review, description }) => (
                <button
                  key={name}
                  type="button"
                  disabled={loading}
                  onClick={() => open(start(review))}
                  className="group flex flex-col justify-between gap-2 p-4 text-left transition-colors hover:bg-[#FAF6EE] disabled:opacity-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-base text-foreground group-hover:text-brand">
                      Try the {name.toLowerCase()} example
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Below-the-Fold Editorial Broadside Spread */}
      <div className="mx-auto flex max-w-6xl flex-col gap-16 px-4 py-14 sm:px-6 sm:py-20">
        {/* Spread 1: Inverted Espresso Specimen + Numbered Editorial Rules */}
        <section
          className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12"
          aria-labelledby="proof-engine-heading"
        >
          <div className="rounded-2xl bg-[#161412] p-6 text-[#F6F4EF] shadow-lg sm:p-8 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-serif text-2xl text-[#FFFDF9]">
                  Verification ledger specimen
                </h2>
                <p className="mt-1 text-xs text-[#B5AEA4]">
                  Deterministic TypeScript checks run before any line earns
                  Confirmed.
                </p>
              </div>
              <Badge variant="verified">Verified in code</Badge>
            </div>

            <div className="mt-5 flex flex-col gap-4">
              <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#201D19] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[#B5AEA4]">
                    Span S5 · UTF-16 [276..328]
                  </span>
                  <Badge variant="verified">Confirmed</Badge>
                </div>
                <p className="text-sm font-medium text-[#FFFDF9]">
                  Platform & size: Android only, 5 screens max, iOS skipped
                </p>
                <blockquote className="border-l-2 border-[#166549] pl-3 text-xs leading-relaxed text-[#CFC8BE]">
                  “Actually make it 5 screens max, skip iOS for now, Android
                  only.”
                </blockquote>
              </div>

              <div className="flex flex-col gap-2 rounded-xl border border-[#C83E25]/40 bg-[#C83E25]/12 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[#F8B4A3]">
                    Span S1 + S2 · Clash detector
                  </span>
                  <Badge variant="darkWarn">Needs decision</Badge>
                </div>
                <p className="text-sm font-medium text-[#FFFDF9]">
                  Scope vs deadline: App like Uber collides with live by Friday
                  asap
                </p>
              </div>

              <div className="pt-1">
                <Link
                  href="/how-it-works"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F8B4A3] transition-colors hover:text-[#FFFDF9]"
                >
                  Inspect the 5-stage pipeline
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-6 lg:col-span-5">
            <div>
              <h2
                id="proof-engine-heading"
                className="font-serif text-3xl leading-tight text-foreground"
              >
                Every claim carries a receipt.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                Instead of smoothing over gaps like a generic chat wrapper,
                BriefReady locks every sentence to character offsets and flags
                drift the second wording changes.
              </p>
            </div>

            <div className="flex flex-col divide-y divide-border border-t border-border">
              <div className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 py-4">
                <span className="font-mono text-xs font-semibold text-brand">
                  01
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Exact UTF-16 offset verification
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Every client quote binds to a numbered sentence and offset.
                    Unverified claims downgrade automatically to Unclear.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 py-4">
                <span className="font-mono text-xs font-semibold text-brand">
                  02
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Automatic builder isolation
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Paste a full two-way WhatsApp thread and your own
                    suggestions stay muted so they never turn into client facts.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 py-4">
                <span className="font-mono text-xs font-semibold text-brand">
                  03
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Drift guard on manual edits
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Editing a confirmed item resets approval and warns you to
                    verify that your wording still matches the client&apos;s
                    quote.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <Separator />

        {/* Spread 2: Conversational Commons + Live Context Lens */}
        <section
          className="flex flex-col gap-6"
          aria-labelledby="commons-preview-heading"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <h2
                id="commons-preview-heading"
                className="font-serif text-3xl leading-tight text-foreground"
              >
                Real builder threads, scanned into Studio context.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Studio blends matching stories from Commons with live search to
                surface project norms, target audience, and client mindset —
                always kept strictly separate from confirmed client facts.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="brand" size="sm" asChild>
                <Link href="/commons">
                  Browse Commons
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {SEED_THREADS.slice(0, 2).map((th) => (
              <article
                key={th.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-2xs"
              >
                <div className="flex flex-col gap-2.5">
                  <h3 className="font-serif text-lg leading-snug text-foreground">
                    {th.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="signal" className="tabular-nums">
                      <ThumbsUp className="size-3" />
                      {th.votes}
                    </Badge>
                    <span className="font-medium text-foreground">
                      u/{th.author}
                    </span>
                    <span>·</span>
                    <span>{th.role}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {th.takeaways[0]}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  {th.sampleRequest && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setInput(th.sampleRequest!);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                        toast.success("Loaded Commons prompt into Proof Desk");
                      }}
                    >
                      <Sparkles data-icon="inline-start" />
                      Test prompt in Studio
                    </Button>
                  )}
                  <Button variant="ghost" size="xs" asChild>
                    <Link href="/commons">
                      <MessageSquareText data-icon="inline-start" />
                      Read {th.comments.length} replies
                    </Link>
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function Examples({
  open,
  disabled = false,
}: {
  open: (s: State) => void;
  disabled?: boolean;
}) {
  return (
    <div className="examples mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
      {examples.map(({ name, review, description }) => (
        <button
          key={name}
          type="button"
          disabled={disabled}
          onClick={() => open(start(review))}
          className="flex flex-col gap-1 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-brand/50"
        >
          <span className="font-serif text-sm text-foreground">
            Try the {name.toLowerCase()} example
          </span>
          <span className="text-xs text-muted-foreground">{description}</span>
        </button>
      ))}
    </div>
  );
}

export default function Home({ privacy }: { privacy: ReactNode }) {
  const [s, setState] = useState<State>();
  const [tab, setTab] = useState("Review");
  const [format, setFormat] = useState<(typeof formats)[number]>("WhatsApp");
  const [status, setStatus] = useState("");
  const [undo, setUndo] = useState<State>();
  const [reset, setReset] = useState(0);
  const [archiveId, setArchiveId] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const reviewing = Boolean(s);
  const [showExamples, setShowExamples] = useState(false);
  const [manualCopy, setManualCopy] = useState<{
    text: string;
    snapshot?: ReturnType<typeof questions>;
  }>();
  const position = useRef(0);
  const [draft, setDraft] = useState("");
  const [conflict, setConflict] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const last = useRef<string | null>(null);
  const lastDraft = useRef<string | null>(null);

  const load = useCallback(() => {
    try {
      const raw = localStorage.getItem(key);
      last.current = raw;
      lastDraft.current = localStorage.getItem(draftKey);
      const next = restore(raw);
      position.current = window.history.state?.position ?? 0;
      const startPage = window.history.state?.briefTab === "Start";
      setState(startPage ? undefined : next);
      setDraft(
        startPage && next && next.review.source !== "sample"
          ? next.review.text
          : (lastDraft.current ?? "").slice(0, 20000),
      );
      setFormat(
        formats.find((f) => f === localStorage.getItem(key + ".format")) ??
          "WhatsApp",
      );
      setConflict(false);
      setManualCopy(undefined);
      setShowExamples(false);
      setUndo(undefined);
      setStatus("");
      setTab(historyTab());
      if (next && !startPage && !window.history.state?.briefTab)
        replaceTab("Review");
      setReset((n) => n + 1);
    } catch {
      setBlocked(true);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    function external(e: StorageEvent) {
      if (e.key !== key && e.key !== draftKey && e.key !== null) return;
      if (
        document.querySelector(
          "article form,.split form,.start textarea:focus,.reply textarea:focus",
        )
      )
        setConflict(true);
      else load();
    }
    function warn(e: BeforeUnloadEvent) {
      if (
        document.querySelector(".split form") ||
        document.querySelector("article form")
      )
        e.preventDefault();
    }
    window.history.scrollRestoration = "manual";
    window.addEventListener("storage", external);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", external);
      window.removeEventListener("beforeunload", warn);
    };
  }, [load]);

  useEffect(() => {
    function pop() {
      const target = window.history.state?.position ?? 0;
      if (target === position.current) return;
      const offset = returnOffset(
        position.current,
        target,
        dirtyEditor(),
        confirmLeave,
      );
      if (offset) {
        window.history.go(offset);
        return;
      }
      position.current = target;
      if (window.history.state?.briefTab === "Start" || !reviewing) {
        load();
        return;
      }
      setTab(historyTab());
      setManualCopy(undefined);
      setUndo(undefined);
      setStatus("");
    }
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [load, reviewing]);

  useLayoutEffect(() => {
    if (reviewing) heading.current?.focus({ preventScroll: true });
    else if (reset)
      document.querySelector("textarea")?.focus({ preventScroll: true });
    if (reset) window.scrollTo(0, window.history.state?.y ?? 0);
  }, [tab, reviewing, reset]);

  function persist(next: State | undefined, text: string, force = false) {
    if (blocked) return;
    try {
      if (
        !force &&
        (conflict ||
          localStorage.getItem(key) !== last.current ||
          localStorage.getItem(draftKey) !== lastDraft.current)
      ) {
        setConflict(true);
        return;
      }
      if (next) {
        const raw = JSON.stringify(next);
        localStorage.setItem(key, raw);
        last.current = raw;
        if (text) localStorage.setItem(draftKey, text);
        else localStorage.removeItem(draftKey);
        lastDraft.current = text || null;
      } else {
        localStorage.setItem(draftKey, text);
        lastDraft.current = text;
        localStorage.removeItem(key);
        last.current = null;
      }
    } catch {
      setBlocked(true);
    }
  }

  function update(next: State, message: string) {
    const reversible = [
      "Item deleted",
      "Question removed",
      "Word dismissed",
    ].includes(message);
    setUndo(reversible ? s : undefined);
    if (reversible)
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>("[role=status] button")?.focus(),
      );
    setState(next);
    setManualCopy(undefined);
    if (message === "Item restored") heading.current?.focus();
    setStatus(message);
    persist(
      next,
      next.review.source === "sample"
        ? draft
        : next.review.source === "fallback"
          ? next.review.text
          : "",
    );
  }

  function clear() {
    if (
      !window.confirm(
        "Start over and delete the saved review, message and reply from this browser?",
      )
    )
      return;
    try {
      for (const name of [key, draftKey, key + ".format"])
        localStorage.removeItem(name);
      last.current = null;
      lastDraft.current = null;
      setStatus("Saved data deleted.");
    } catch {
      setBlocked(true);
      setStatus("Couldn’t delete saved data.");
    }
    replaceTab("Start");
    setState(undefined);
    setArchiveId(undefined);
    setManualCopy(undefined);
    setShowExamples(false);
    setDraft("");
    setConflict(false);
    setFormat("WhatsApp");
    setUndo(undefined);
    setTab("Review");
    setReset((n) => n + 1);
  }

  function open(next: State) {
    if (!s) position.current = visit("Review");
    else replaceTab("Review");
    if (next.review.source === "fallback") setDraft(next.review.text);
    else if (next.review.source !== "sample") setDraft("");
    setArchiveId(undefined);
    setShowExamples(false);
    setTab("Review");
    setReset((n) => n + 1);
    update(next, "");
  }

  function back() {
    replaceTab("Start");
    setState(undefined);
    setUndo(undefined);
    setTab("Review");
    setStatus("");
    setManualCopy(undefined);
    setShowExamples(false);
    setReset((n) => n + 1);
    persist(undefined, draft);
  }

  function navigate(name: string) {
    if (name !== tab && dirtyEditor() && !confirmLeave()) return;
    if (name !== tab) position.current = visit(name);
    setTab(name);
    setManualCopy(undefined);
    setUndo(undefined);
    setStatus("");
  }

  function handleSaveArchive() {
    if (!s) return;
    const saved = saveToArchive(s, archiveId);
    if (saved) {
      setArchiveId(saved.id);
      window.dispatchEvent(new Event("briefready:archive"));
      setStatus("Saved to Briefs archive");
      toast.success("Saved to Briefs archive");
    } else {
      setStatus("Couldn’t save to Briefs archive");
      toast.error("Couldn’t save to Briefs archive");
    }
  }

  function selectFormat(choice: (typeof formats)[number]) {
    setFormat(choice);
    try {
      localStorage.setItem(key + ".format", choice);
    } catch {
      setStatus("Couldn’t save the format");
    }
  }

  async function clipboard() {
    if (!s) return;
    const text = copy(s, tab, format);
    const snapshot = tab === "Questions" ? questions(s) : undefined;
    try {
      await navigator.clipboard.writeText(text);
      setManualCopy(undefined);
      if (snapshot) update(copied(s, undefined, snapshot), format + " copied");
      else setStatus(format + " copied");
      toast.success(`${format} ${tab.toLowerCase()} copied`);
    } catch {
      setManualCopy({ text, snapshot });
      setStatus("Copy the selected text.");
      requestAnimationFrame(() =>
        document.querySelector<HTMLTextAreaElement>("#copy-text")?.select(),
      );
    }
  }

  return (
    <div className={s ? "mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8" : ""}>
      <main id="main" tabIndex={-1}>
        {blocked && (
          <Alert variant="destructive" className="mb-4">
            <AlertTriangle />
            <AlertDescription>
              Saving is off. Browser storage is unavailable.
            </AlertDescription>
          </Alert>
        )}

        {conflict && (
          <Alert className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <AlertDescription>
              Another tab saved changes. Choose which version to keep.
            </AlertDescription>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={load}>
                Load other tab
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  persist(s, draft, true);
                  setConflict(false);
                }}
              >
                Keep this tab
              </Button>
            </div>
          </Alert>
        )}

        {!s ? (
          <>
            <Start
              key={reset}
              privacy={privacy}
              input={draft}
              setInput={(value) => {
                setDraft(value);
                persist(undefined, value);
              }}
              open={open}
            />
            {status && (
              <div
                role="status"
                className="mx-auto max-w-6xl px-4 pb-4 sm:px-6"
              >
                <div className="rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground">
                  {status}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col gap-5">
            {s.review.source === "sample" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-2.5">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Badge variant="signal">Example</Badge>
                  <span>Example, written by hand</span>
                </div>
                <Button variant="ghost" size="sm" onClick={back}>
                  Back to my message
                </Button>
              </div>
            )}

            {s.review.source === "fallback" && (
              <Alert variant="destructive">
                <AlertTriangle />
                <AlertTitle>Local check mode</AlertTitle>
                <AlertDescription className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    Our AI isn’t available right now. We marked vague words and
                    listed common questions. Nothing is confirmed yet.
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" onClick={back}>
                      Try again
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowExamples(!showExamples)}
                      aria-expanded={showExamples}
                    >
                      See an example
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {s.review.source === "fallback" && showExamples && (
              <Examples open={open} />
            )}

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <h1
                ref={heading}
                tabIndex={-1}
                className="font-serif text-3xl text-foreground outline-none sm:text-4xl"
              >
                {tab}
              </h1>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleSaveArchive}>
                  {archiveId ? (
                    <BookmarkCheck data-icon="inline-start" />
                  ) : (
                    <Bookmark data-icon="inline-start" />
                  )}
                  {archiveId ? "Update archive" : "Save to archive"}
                </Button>
                <Button variant="ghost" size="sm" onClick={clear}>
                  <RotateCcw data-icon="inline-start" />
                  Start over
                </Button>

                {tab === "Review" ? (
                  <Button size="sm" onClick={() => navigate("Brief")}>
                    Go to brief
                    <ArrowRight data-icon="inline-end" />
                  </Button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <ToggleGroup
                      type="single"
                      value={format}
                      onValueChange={(val) => {
                        const choice = formats.find((f) => f === val);
                        if (choice) selectFormat(choice);
                      }}
                      variant="outline"
                      size="sm"
                      aria-label="Choose copy format"
                    >
                      {(["WhatsApp", "Email", "Markdown"] as const).map((f) => (
                        <ToggleGroupItem key={f} value={f} className="text-xs">
                          {f}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>

                    <select
                      className="sr-only"
                      tabIndex={-1}
                      aria-label="Copy format"
                      value={format}
                      onChange={(e) => {
                        const choice = formats.find(
                          (f) => f === e.target.value,
                        );
                        if (choice) selectFormat(choice);
                      }}
                    >
                      {["WhatsApp", "Email", "Markdown"].map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>

                    <Button variant="brand" size="sm" onClick={clipboard}>
                      <Copy data-icon="inline-start" />
                      Copy {tab.toLowerCase()}
                    </Button>
                  </div>
                )}
              </div>
            </div>

            <nav
              className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-border"
              aria-label="Review pages"
            >
              {tabs.map((name) => {
                const activeTab = tab === name;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-current={activeTab ? "page" : undefined}
                    onClick={() => navigate(name)}
                    className={cn(
                      "relative shrink-0 px-3.5 py-2.5 text-sm font-medium transition-colors",
                      activeTab
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {name}
                    {activeTab && (
                      <motion.span
                        layoutId="studio-tab-underline"
                        transition={{
                          type: "spring",
                          stiffness: 460,
                          damping: 36,
                        }}
                        className="absolute inset-x-1 bottom-0 h-0.5 bg-brand"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {(status || undo) && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground"
              >
                <span>{status}</span>
                {undo && (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => update(undo, "Item restored")}
                  >
                    <Undo2 data-icon="inline-start" />
                    Undo
                  </Button>
                )}
              </div>
            )}

            {manualCopy && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="copy-text">Text to copy</Label>
                <Textarea
                  id="copy-text"
                  rows={7}
                  readOnly
                  value={manualCopy.text}
                  onCopy={(e) => {
                    const box = e.currentTarget;
                    if (
                      manualCopy.snapshot &&
                      box.selectionStart === 0 &&
                      box.selectionEnd === box.value.length
                    ) {
                      update(
                        copied(s, undefined, manualCopy.snapshot),
                        "Questions copied",
                      );
                      setManualCopy(manualCopy);
                    }
                  }}
                  onFocus={(e) => e.currentTarget.select()}
                />
              </div>
            )}

            {tab === "Review" ? (
              <ReviewScreen key={reset} s={s} update={update} />
            ) : tab === "Questions" ? (
              <Questions key={reset} s={s} update={update} />
            ) : (
              <Brief
                key={tab + reset}
                s={s}
                update={update}
                checklist={tab === "Checklist"}
              />
            )}
          </div>
        )}

        <div className={s ? "mt-12" : "mx-auto max-w-6xl px-4 pb-10 sm:px-6"}>
          <Separator className="mb-4" />
          <footer className="flex flex-col items-start justify-between gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center">
            <span>
              BriefReady · Quote-locked client briefs. Saved locally in your
              browser.
            </span>
            {!blocked && (s || draft) && (
              <Button variant="destructive" size="xs" onClick={clear}>
                Delete saved draft
              </Button>
            )}
          </footer>
        </div>
      </main>
    </div>
  );
}
