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
  CheckCircle2,
  Copy,
  CornerDownLeft,
  FileText,
  GitCompareArrows,
  Loader2,
  Lock,
  MessageSquareText,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
  Undo2,
  UserX,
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
        tag: "Clash warning",
        spanIds: ["S1"],
        text: "Uber-like app [S1] collides with by Friday asap [S2]",
      },
      {
        variant: "signal" as const,
        tag: "Top question",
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
        tag: "Not included",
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
        tag: "Client provides",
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
      <section
        className="obsidian-stage border-b border-white/10 text-zinc-50"
        aria-label="BriefReady live workspace"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-12 lg:gap-10">
          <div className="flex flex-col gap-5 lg:col-span-7">
            <div className="flex flex-col gap-3">
              <h1 className="text-4xl font-semibold tracking-[-0.04em] text-zinc-50 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.04]">
                No quote, no fact.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-zinc-300 sm:text-[17px]">
                Paste any messy WhatsApp chat or email to separate verbatim
                client commitments from vague adjectives, hidden scope clashes,
                and missing decisions.
              </p>
            </div>

            <Card className="start border-zinc-800 bg-card text-foreground shadow-2xl">
              <CardContent className="p-4 sm:p-6">
                <form
                  className="flex flex-col gap-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit();
                  }}
                >
                  <div className="flex flex-col gap-2">
                    <Label
                      htmlFor="client-message-box"
                      className="text-sm font-semibold text-foreground"
                    >
                      Client message
                    </Label>
                    <Textarea
                      id="client-message-box"
                      rows={6}
                      placeholder="Paste a client WhatsApp chat, email, or rough brief here…"
                      value={input}
                      maxLength={20000}
                      readOnly={loading}
                      className="min-h-[144px] resize-y bg-background font-sans text-sm leading-relaxed"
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

                  {trimmed && (
                    <div
                      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-border bg-muted/70 px-3 py-2 text-xs text-muted-foreground"
                      aria-live="polite"
                    >
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <FileText className="size-3.5 text-brand" />
                        <strong className="font-mono text-foreground">
                          {clientSpanCount}
                        </strong>
                        client {clientSpanCount === 1 ? "span" : "spans"}{" "}
                        indexed
                      </span>
                      {builderSpanCount > 0 && (
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <ShieldAlert className="size-3.5 text-amber-600" />
                          <strong className="font-mono text-foreground">
                            {builderSpanCount}
                          </strong>
                          builder {builderSpanCount === 1 ? "line" : "lines"}{" "}
                          isolated
                        </span>
                      )}
                      {maskedContacts > 0 && (
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <Lock className="size-3.5 text-emerald-600" />
                          <strong className="font-mono text-foreground">
                            {maskedContacts}
                          </strong>
                          {maskedContacts === 1 ? "contact" : "contacts"} ready
                          to mask
                        </span>
                      )}
                    </div>
                  )}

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
                      <div className="mt-2 flex flex-wrap gap-3">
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
              </CardContent>
            </Card>
          </div>

          <aside
            className="overflow-hidden rounded-xl border border-white/10 bg-[#111318] shadow-2xl lg:col-span-5"
            aria-label="Interactive verification preview"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#161922] px-3 py-2">
              <div
                className="flex flex-wrap items-center gap-1"
                role="tablist"
                aria-label="Preview scenarios"
              >
                {STAGE_DEMOS.map((d) => {
                  const selected = demoId === d.id;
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
                        "relative rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                        selected
                          ? "text-zinc-50"
                          : "text-zinc-400 hover:text-zinc-200",
                      )}
                    >
                      {d.tab}
                      {selected && (
                        <motion.span
                          layoutId="hero-demo-tab-indicator"
                          transition={{
                            type: "spring",
                            stiffness: 480,
                            damping: 36,
                          }}
                          className="absolute inset-x-1.5 bottom-0 h-0.5 bg-blue-500"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setInput(demo.message);
                  toast.success(`Loaded "${demo.tab}" into Studio composer`);
                }}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-xs font-medium text-zinc-100 transition-colors hover:border-blue-500 hover:bg-blue-600 hover:text-white focus-visible:border-blue-400 focus-visible:bg-blue-600 focus-visible:text-white focus-visible:outline-none"
              >
                <CornerDownLeft className="size-3.5" />
                Load into box
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={demo.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
              >
                <div className="border-b border-white/10 p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between text-xs font-medium text-zinc-400">
                    <span>{demo.channel}</span>
                    <span className="font-mono text-[11px] text-zinc-500">
                      UTF-16 spans
                    </span>
                  </div>
                  <div className="flex flex-col divide-y divide-white/10">
                    {demo.highlights.map((h) => {
                      const isLinked = linkedSpans.includes(h.id);
                      const isMuted = "muted" in h && h.muted;
                      return (
                        <div
                          key={h.id}
                          className={cn(
                            "grid grid-cols-[28px_minmax(0,1fr)] gap-2 rounded-md px-2 py-2.5 text-sm leading-relaxed transition-colors",
                            isMuted
                              ? "text-zinc-500 line-through"
                              : "text-zinc-100",
                            isLinked &&
                              "bg-blue-500/20 ring-1 ring-blue-400/50",
                          )}
                        >
                          <span className="pt-0.5 font-mono text-xs text-zinc-400">
                            {h.id}
                          </span>
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span>{h.text}</span>
                            {"vague" in h && h.vague && (
                              <Badge variant="darkWarn">{h.vague}</Badge>
                            )}
                            {isMuted && (
                              <Badge
                                variant="darkMuted"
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

                <div className="bg-card p-4 text-foreground sm:p-5">
                  <div className="mb-2.5 flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
                    <span>Verified output</span>
                    <span className="hidden sm:inline">
                      Hover a line to trace its quote
                    </span>
                  </div>
                  <div className="flex flex-col divide-y divide-border">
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
                            "grid w-full grid-cols-1 items-baseline gap-1.5 rounded-md px-2 py-2.5 text-left text-sm transition-colors sm:grid-cols-[108px_minmax(0,1fr)] sm:gap-3",
                            isActive
                              ? "bg-accent text-foreground"
                              : "hover:bg-muted/60",
                          )}
                        >
                          <Badge variant={o.variant}>{o.tag}</Badge>
                          <span className="text-foreground/90">{o.text}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </aside>
        </div>
      </section>

      <div className="mx-auto flex max-w-7xl flex-col gap-16 px-4 py-12 sm:px-6 sm:py-16">
        <section aria-labelledby="samples-heading" className="flex flex-col gap-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2
                id="samples-heading"
                className="text-2xl font-semibold tracking-tight text-foreground"
              >
                Inspect a complete brief in one click
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Explore hand-verified reviews with clickable quotes, checklists,
                and reply round-trips.
              </p>
            </div>
            <Button variant="outline" size="sm" asChild className="w-fit">
              <Link href="/briefs">
                Open Briefs archive
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </div>

          <div className="examples grid grid-cols-1 gap-4 md:grid-cols-3">
            {examples.map(({ name, review, description }) => (
              <button
                key={name}
                type="button"
                disabled={loading}
                onClick={() => open(start(review))}
                className="group flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-5 text-left shadow-xs transition-all hover:border-brand/50 hover:shadow-sm disabled:opacity-50"
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground group-hover:text-brand">
                      Try the {name.toLowerCase()} example
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Badge variant="secondary">Hand-verified</Badge>
                  <Badge variant="outline">Clickable quotes</Badge>
                </div>
              </button>
            ))}
          </div>
        </section>

        <Separator />

        <section
          className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12"
          aria-labelledby="proof-engine-heading"
        >
          <div className="flex flex-col gap-6 lg:col-span-5">
            <div>
              <h2
                id="proof-engine-heading"
                className="text-2xl font-semibold tracking-tight text-foreground"
              >
                Every claim carries a receipt
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Instead of guessing a smooth summary, BriefReady runs
                deterministic checks in code before anything earns a Confirmed
                stamp.
              </p>
            </div>

            <div className="flex flex-col divide-y divide-border border-t border-border">
              <div className="flex gap-3 py-4">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Exact UTF-16 offset verification
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Every client quote binds to a numbered sentence and
                    character offset. Unverified claims downgrade automatically
                    to Unclear.
                  </p>
                </div>
              </div>
              <div className="flex gap-3 py-4">
                <UserX className="mt-0.5 size-4 shrink-0 text-brand" />
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Automatic builder isolation
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Paste a full two-way WhatsApp chat and your own suggestions
                    stay muted so they never turn into client commitments.
                  </p>
                </div>
              </div>
              <div className="flex gap-3 py-4">
                <GitCompareArrows className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Drift guard on manual edits
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Rewriting a confirmed item resets approval and warns you to
                    check that your wording still matches the client&apos;s
                    quote.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-4">
              <div>
                <CardTitle className="text-base">
                  Verification ledger specimen
                </CardTitle>
                <CardDescription>
                  How deterministic TypeScript guards lock claims to source
                  offsets.
                </CardDescription>
              </div>
              <Badge variant="verified">Verified in code</Badge>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 pt-5">
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-muted-foreground">
                    Span S5 · UTF-16 [276..328]
                  </span>
                  <Badge variant="verified">Confirmed</Badge>
                </div>
                <p className="text-sm font-medium text-foreground">
                  Platform & size: Android only, 5 screens max, iOS skipped
                </p>
                <blockquote className="border-l-2 border-emerald-500 pl-3 text-xs leading-relaxed text-muted-foreground">
                  “Actually make it 5 screens max, skip iOS for now, Android
                  only.”
                </blockquote>
              </div>

              <div className="flex flex-col gap-2 rounded-lg border border-red-200 bg-red-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-red-700">
                    Span S1 + S2 · Clash detector
                  </span>
                  <Badge variant="warning">Needs decision</Badge>
                </div>
                <p className="text-sm font-medium text-foreground">
                  Scope vs deadline: App like Uber collides with live by Friday
                  asap
                </p>
              </div>

              <div>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/how-it-works">
                    Inspect the 5-stage pipeline
                    <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>

        <Separator />

        <section
          className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12"
          aria-labelledby="commons-preview-heading"
        >
          <div className="flex flex-col gap-4 lg:col-span-7">
            {SEED_THREADS.slice(0, 2).map((th) => (
              <Card key={th.id}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base leading-snug">
                    {th.title}
                  </CardTitle>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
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
                </CardHeader>
                <CardContent className="flex flex-col gap-3 pt-0">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {th.takeaways[0]}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {th.sampleRequest && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setInput(th.sampleRequest!);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                          toast.success("Loaded Commons prompt into Studio");
                        }}
                      >
                        <Sparkles data-icon="inline-start" />
                        Test prompt in Studio
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" asChild>
                      <Link href="/commons">
                        <MessageSquareText data-icon="inline-start" />
                        Read {th.comments.length} replies
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="flex flex-col gap-5 lg:col-span-5">
            <div>
              <h2
                id="commons-preview-heading"
                className="text-2xl font-semibold tracking-tight text-foreground"
              >
                Live web + Commons context lens
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Studio automatically matches relevant discussions from Commons
                and blends them with live search to explain project norms,
                target audience, and client mindset.
              </p>
            </div>

            <div className="flex flex-col divide-y divide-border border-t border-border">
              <div className="py-3.5">
                <h3 className="text-sm font-semibold text-foreground">
                  Strictly separated from client facts
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Inferred context sits in its own read-only panel inside Brief
                  so it helps you ask smarter questions without polluting
                  confirmed requirements.
                </p>
              </div>
              <div className="py-3.5">
                <h3 className="text-sm font-semibold text-foreground">
                  Conversational builder & client threads
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Share real scoping stories or open briefs in natural language.
                  BriefReady scans takeaways automatically for future reviews.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button asChild>
                <Link href="/commons">
                  Browse Commons
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/briefs">Open Briefs archive</Link>
              </Button>
            </div>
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
          <span className="text-sm font-semibold text-foreground">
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
    <div className={s ? "mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8" : ""}>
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
                className="mx-auto max-w-7xl px-4 pb-4 sm:px-6"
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
                className="text-2xl font-semibold tracking-tight text-foreground outline-none sm:text-3xl"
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

        <div className={s ? "mt-12" : "mx-auto max-w-7xl px-4 pb-10 sm:px-6"}>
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
