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
import { SiteFooter } from "./shell";
import { confirmLeave, dirtyEditor, returnOffset } from "./editor";

const key = "briefready.v1";
const draftKey = key + ".draft";
const tabs = ["Review", "Brief", "Checklist", "Questions"];

const STAGE_DEMOS = [
  {
    id: "clash",
    tab: "Hinglish clash",
    message:
      "[10:12 AM] Rohan (Client): Hi bhai, need a modern clean app like Uber for my laundry pickup startup in Pune. Need it live by Friday asap. Budget around 8000 rupees max maybe, could you do UPI payments too?\n[10:14 AM] Dev (You): For Friday we'd probably only manage a simple landing page with a WhatsApp booking button.\n[10:15 AM] Rohan (Client): Actually make it 5 screens max, skip iOS for now, Android only.",
    outputs: [
      {
        variant: "verified" as const,
        tag: "Confirmed",
        span: "S5",
        text: "Android only, 5 screens max, iOS excluded",
      },
      {
        variant: "warning" as const,
        tag: "Clash",
        span: "S1+S2",
        text: "App like Uber collides with live by Friday asap",
      },
      {
        variant: "secondary" as const,
        tag: "Excluded",
        span: "S4",
        text: "Builder line ignored automatically",
      },
      {
        variant: "signal" as const,
        tag: "Ask first",
        span: "Q1",
        text: "Ship a 5-screen Android pilot by Friday, or move the date?",
      },
    ],
  },
  {
    id: "clinic",
    tab: "Dental clinic",
    message:
      "We run a small dental clinic in Bengaluru and need a 4-page website: Home, Services, Doctors, Contact. No online booking and no payment gateway needed. Could you do this for ₹25,000? Also maybe we could add a blog in phase 2 later.",
    outputs: [
      {
        variant: "verified" as const,
        tag: "Confirmed",
        span: "S1",
        text: "4 pages: Home, Services, Doctors, Contact",
      },
      {
        variant: "decision" as const,
        tag: "Excluded",
        span: "S2",
        text: "No online booking or payment gateway",
      },
      {
        variant: "warning" as const,
        tag: "Unclear",
        span: "S3",
        text: "₹25,000 asked as a question, not confirmed",
      },
      {
        variant: "signal" as const,
        tag: "Ask first",
        span: "Q1",
        text: "Confirm ₹25,000 budget and who writes page copy?",
      },
    ],
  },
  {
    id: "fest",
    tab: "Fest reels",
    message:
      "Hey! We need 3 Instagram promo reels (30 seconds each) and 1 A3 print poster for our IIT Patna annual tech fest Celesta. Final files needed by 18 October. We will share the official logo and brand colors tomorrow. Please don't use copyrighted music.",
    outputs: [
      {
        variant: "verified" as const,
        tag: "Confirmed",
        span: "S1",
        text: "3 Instagram reels (30s each) + 1 A3 print poster",
      },
      {
        variant: "verified" as const,
        tag: "Deadline",
        span: "S2",
        text: "Final files due 18 October",
      },
      {
        variant: "verified" as const,
        tag: "Client input",
        span: "S3",
        text: "Official logo and brand colors shared tomorrow",
      },
      {
        variant: "secondary" as const,
        tag: "Missing",
        span: "Q1",
        text: "Caption style, editable source files, and single approver",
      },
    ],
  },
] as const;

const PILLARS = [
  {
    num: "01",
    title: "Exact quote receipts",
    body: "Every confirmed line locks to a sentence offset. Unquoted claims drop to Unclear automatically.",
  },
  {
    num: "02",
    title: "Speaker isolation",
    body: "Paste a two-way WhatsApp thread and your own suggestions stay muted instead of becoming promises.",
  },
  {
    num: "03",
    title: "Reply round-trips",
    body: "Copy ranked A/B/C questions for WhatsApp or Email, paste back 1A 2B, and approve every change.",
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
      {/* Clean, Breathing Daylight Masthead + Living Proof Desk */}
      <section
        className="editorial-paper border-b border-border"
        aria-label="BriefReady live proof desk"
      >
        <div className="mx-auto max-w-5xl px-4 pt-10 pb-12 sm:px-6 sm:pt-14 sm:pb-16">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto max-w-2xl text-center"
          >
            <h1 className="font-serif text-4xl leading-[1.06] tracking-[-0.02em] text-foreground sm:text-5xl lg:text-[4.1rem]">
              Every client brief,{" "}
              <span className="relative inline-block">
                <span className="relative z-10">verified</span>
                <svg
                  viewBox="0 0 210 16"
                  fill="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1 left-0 h-3 w-full text-brand"
                  preserveAspectRatio="none"
                >
                  <motion.path
                    d="M3 11.5C42 4.5 112 3.8 206 9.2"
                    stroke="currentColor"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{
                      duration: 0.72,
                      delay: 0.22,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                  <motion.path
                    d="M16 14.2C74 10.6 140 10.8 194 12.6"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 0.55 }}
                    transition={{
                      duration: 0.55,
                      delay: 0.5,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                </svg>
              </span>{" "}
              to the quote.
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.48,
                delay: 0.14,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="mx-auto mt-5 max-w-lg text-base leading-relaxed text-muted-foreground"
            >
              Paste any client chat or email to separate confirmed facts from
              vague wording, scope clashes, and missing decisions.
            </motion.p>
          </motion.div>

          {/* Focused Proof Desk */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{
              duration: 0.58,
              delay: 0.22,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="mx-auto mt-10 overflow-hidden rounded-2xl border border-[#DAD2C5] bg-card shadow-[0_24px_64px_-28px_rgba(22,20,18,0.16)] sm:mt-12"
          >
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[#F2EEE6] px-4 py-2.5 sm:px-5">
              <div
                className="flex flex-wrap items-center gap-1"
                role="tablist"
                aria-label="Sample scenarios"
              >
                {STAGE_DEMOS.map((d) => {
                  const selected = demoId === d.id && !trimmed;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setDemoId(d.id)}
                      className={cn(
                        "relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                        selected
                          ? "text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {selected && (
                        <motion.span
                          layoutId="desk-demo-active-tab"
                          transition={{
                            type: "spring",
                            stiffness: 500,
                            damping: 36,
                          }}
                          className="absolute inset-0 rounded-md bg-card shadow-2xs ring-1 ring-border"
                        />
                      )}
                      <span className="relative z-10">{d.tab}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {trimmed ? (
                  <>
                    <motion.div
                      initial={{ opacity: 0, x: 6 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-muted-foreground"
                      aria-live="polite"
                    >
                      <span className="inline-flex items-center gap-1 text-foreground">
                        <FileText className="size-3 text-brand" />
                        {clientSpanCount}{" "}
                        {clientSpanCount === 1 ? "span" : "spans"}
                      </span>
                      {builderSpanCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[#9A4A0A]">
                          <ShieldAlert className="size-3" />
                          {builderSpanCount} builder excluded
                        </span>
                      )}
                      {maskedContacts > 0 && (
                        <span className="inline-flex items-center gap-1 text-[#166549]">
                          <Lock className="size-3" />
                          {maskedContacts} masked
                        </span>
                      )}
                    </motion.div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setInput("");
                        setClient("");
                      }}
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
                      toast.success(`Loaded "${demo.tab}" into editor`);
                    }}
                    className="border-[#D2C9BA] bg-card text-foreground hover:border-brand hover:bg-brand hover:text-white"
                  >
                    <CornerDownLeft data-icon="inline-start" />
                    Load into box
                  </Button>
                )}
              </div>
            </div>

            {/* Clean 2-Pane Desk */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="start p-5 sm:p-6 lg:col-span-7">
                <form
                  className="flex h-full flex-col justify-between gap-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit();
                  }}
                >
                  <div className="flex flex-col gap-2">
                    <Label
                      htmlFor="client-message-box"
                      className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                    >
                      Client message
                    </Label>
                    <Textarea
                      id="client-message-box"
                      rows={7}
                      placeholder="Paste a client WhatsApp chat, email, or rough brief…"
                      value={input}
                      maxLength={20000}
                      readOnly={loading}
                      className="min-h-[176px] resize-y border-border bg-background/70 font-sans text-sm leading-relaxed focus-visible:bg-card"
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
                </form>
              </div>

              {/* Right 5 cols: Minimalist Output Preview OR Live Span X-Ray */}
              <aside
                className="flex flex-col justify-between border-t border-border bg-[#FAF7F1] p-5 sm:p-6 lg:col-span-5 lg:border-t-0 lg:border-l"
                aria-label={
                  trimmed ? "Live span pre-scan" : "Sample output preview"
                }
              >
                <AnimatePresence mode="wait">
                  {trimmed ? (
                    <motion.div
                      key="live-xray"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2 }}
                      className="flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Live Span X-Ray
                        </span>
                        <Badge variant="verified">Ready</Badge>
                      </div>
                      <div className="max-h-[248px] divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
                        {scannedSpans.slice(0, 7).map((sp, i) => {
                          const snippet = input.slice(sp.start, sp.end).trim();
                          const isBuilder = sp.speaker === "builder";
                          return (
                            <motion.div
                              key={sp.id}
                              initial={{ opacity: 0, x: -6 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{
                                duration: 0.18,
                                delay: Math.min(i * 0.035, 0.22),
                              }}
                              className={cn(
                                "grid grid-cols-[32px_minmax(0,1fr)] gap-2 px-3 py-2.5 text-xs leading-relaxed",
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
                            </motion.div>
                          );
                        })}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key={demo.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2 }}
                      className="flex flex-col gap-3"
                    >
                      <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        What BriefReady extracts
                      </span>
                      <div className="flex flex-col gap-2">
                        {demo.outputs.map((o, i) => (
                          <motion.div
                            key={o.text}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.22, delay: i * 0.055 }}
                            whileHover={{ x: 2 }}
                            className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3 transition-colors hover:border-brand/40"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Badge variant={o.variant}>{o.tag}</Badge>
                              <span className="font-mono text-[11px] text-muted-foreground">
                                [{o.span}]
                              </span>
                            </div>
                            <p className="text-xs leading-relaxed text-foreground">
                              {o.text}
                            </p>
                          </motion.div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </aside>
            </div>
          </motion.div>

          {/* Compact 1-Row Sample Briefs + Subtle Privacy Line */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, delay: 0.36 }}
            className="mx-auto mt-5 flex flex-col items-center justify-between gap-3 sm:flex-row"
          >
            <div className="examples flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground sm:justify-start">
              <span>Inspect a full brief:</span>
              {examples.map(({ name, review }) => (
                <button
                  key={name}
                  type="button"
                  disabled={loading}
                  onClick={() => open(start(review))}
                  className="rounded-md border border-border bg-card px-2.5 py-1 font-medium text-foreground transition-colors hover:border-brand hover:text-brand disabled:opacity-50"
                >
                  Try the {name.toLowerCase()} example
                </button>
              ))}
            </div>
            <p className="text-center text-xs text-muted-foreground sm:text-right">
              {privacy}
            </p>
          </motion.div>
        </div>
      </section>

      {/* Clean, Uncluttered Below-the-Fold Sections */}
      <div className="mx-auto flex max-w-5xl flex-col gap-12 px-4 py-12 sm:px-6 sm:py-14">
        {/* Crisp 3-Pillar Strip */}
        <section
          aria-label="Core verification guarantees"
          className="grid grid-cols-1 gap-8 md:grid-cols-3"
        >
          {PILLARS.map((p, i) => (
            <motion.div
              key={p.num}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{
                duration: 0.45,
                delay: i * 0.08,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="flex flex-col gap-2 border-t border-border pt-5"
            >
              <span className="font-mono text-xs font-semibold text-brand">
                {p.num}
              </span>
              <h2 className="font-serif text-xl text-foreground">{p.title}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {p.body}
              </p>
            </motion.div>
          ))}
        </section>

        <Separator />

        {/* Clean Commons Preview (2 airy cards, zero clutter) */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col gap-6"
          aria-labelledby="commons-preview-heading"
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2
                id="commons-preview-heading"
                className="font-serif text-2xl text-foreground sm:text-3xl"
              >
                From Commons
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Real scoping threads automatically scanned into Studio context.
              </p>
            </div>
            <Button variant="outline" size="sm" asChild className="w-fit">
              <Link href="/commons">
                Browse Commons
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {SEED_THREADS.slice(0, 2).map((th, i) => (
              <motion.article
                key={th.id}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.4,
                  delay: i * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                whileHover={{ y: -2 }}
                className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-sm"
              >
                <div className="flex flex-col gap-2">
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
                        toast.success("Loaded Commons prompt into Studio");
                      }}
                    >
                      <Sparkles data-icon="inline-start" />
                      Test in Studio
                    </Button>
                  )}
                  <Button variant="ghost" size="xs" asChild>
                    <Link href="/commons">
                      <MessageSquareText data-icon="inline-start" />
                      {th.comments.length} replies
                    </Link>
                  </Button>
                </div>
              </motion.article>
            ))}
          </div>
        </motion.section>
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
    <>
      <div className={s ? "mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-12 sm:px-6 sm:pt-8" : "w-full flex-1"}>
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
                  className="mx-auto max-w-5xl px-4 pt-6 sm:px-6"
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
                      Our AI isn’t available right now. We marked vague words
                      and listed common questions. Nothing is confirmed yet.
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
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSaveArchive}
                  >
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
                        {(["WhatsApp", "Email", "Markdown"] as const).map(
                          (f) => (
                            <ToggleGroupItem
                              key={f}
                              value={f}
                              className="text-xs"
                            >
                              {f}
                            </ToggleGroupItem>
                          ),
                        )}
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
        </main>
      </div>

      <SiteFooter
        onDeleteDraft={!blocked && (s || draft) ? clear : undefined}
      />
    </>
  );
}
