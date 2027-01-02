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
import { examples } from "@/lib/examples";
import { speakers, split } from "@/lib/split";
import { getReview } from "@/lib/engine";
import { mask } from "@/lib/input";
import { copied, questions, restore, start, type State } from "@/lib/state";
import { copy, formats } from "@/lib/output";
import { saveToArchive } from "@/lib/workspace";
import { SEED_THREADS } from "@/lib/commons";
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
      { id: "S1", speaker: "Client", text: "need a modern clean app like Uber for my laundry pickup startup in Pune.", vague: "modern clean" },
      { id: "S4", speaker: "Builder excluded", text: "For Friday we'd probably only manage a simple landing page…", muted: true },
      { id: "S5", speaker: "Client", text: "5 screens max, skip iOS for now, Android only." },
    ],
    outputs: [
      { kind: "confirmed", tag: "Confirmed", spanIds: ["S5"], text: "Android only, 5 screens max, iOS excluded [S5]" },
      { kind: "unclear", tag: "Clash warning", spanIds: ["S1"], text: "Uber-like app [S1] collides with by Friday asap [S2]" },
      { kind: "signal-mark", tag: "Top question", spanIds: ["S1", "S5"], text: "Launch a 5-screen Android pilot by Friday, or move the date?" },
    ],
  },
  {
    id: "clinic",
    tab: "Dental clinic",
    channel: "Client email",
    message:
      "We run a small dental clinic in Bengaluru and need a 4-page website: Home, Services, Doctors, Contact. No online booking and no payment gateway needed. Could you do this for ₹25,000? Also maybe we could add a blog in phase 2 later.",
    highlights: [
      { id: "S1", speaker: "Client", text: "4-page website: Home, Services, Doctors, Contact." },
      { id: "S2", speaker: "Client", text: "No online booking and no payment gateway needed." },
      { id: "S3", speaker: "Client", text: "Could you do this for ₹25,000?", vague: "question, not confirmed" },
    ],
    outputs: [
      { kind: "confirmed", tag: "Confirmed", spanIds: ["S1"], text: "4 pages: Home, Services, Doctors, Contact [S1]" },
      { kind: "decision", tag: "Not included", spanIds: ["S2"], text: "Online booking and payment gateway excluded [S2]" },
      { kind: "unclear", tag: "Unclear", spanIds: ["S3"], text: "Budget asked as question [S3]; Phase 2 blog tentative" },
    ],
  },
  {
    id: "fest",
    tab: "Fest reels",
    channel: "Student club brief",
    message:
      "Hey! We need 3 Instagram promo reels (30 seconds each) and 1 A3 print poster for our IIT Patna annual tech fest Celesta. Final files needed by 18 October. We will share the official logo and brand colors tomorrow. Please don't use copyrighted music.",
    highlights: [
      { id: "S1", speaker: "Client", text: "3 Instagram promo reels (30 seconds each) and 1 A3 print poster" },
      { id: "S2", speaker: "Client", text: "Final files needed by 18 October." },
      { id: "S3", speaker: "Client", text: "Please don't use copyrighted music." },
    ],
    outputs: [
      { kind: "confirmed", tag: "Confirmed", spanIds: ["S1", "S2"], text: "3 reels (30s) + 1 A3 poster, due 18 October [S1, S2]" },
      { kind: "confirmed", tag: "Client provides", spanIds: ["S2"], text: "Official logo and brand colors tomorrow" },
      { kind: "missing", tag: "Missing", spanIds: ["S3"], text: "Caption treatment, editable source files, and final approver" },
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
  const [demoId, setDemoId] = useState<(typeof STAGE_DEMOS)[number]["id"]>("clash");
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
  const clientSpanCount = scannedSpans.filter((sp) => sp.speaker === "client").length;
  const builderSpanCount = scannedSpans.filter((sp) => sp.speaker === "builder").length;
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
    <div className="landing-wrap">
      <section className="hero-stage" aria-label="BriefReady live workspace">
        <div className="hero-stage-inner">
          <div className="hero-left">
            <h1 className="hero-display">
              No quote, no fact.
            </h1>
            <p className="hero-subtitle">
              Paste any messy WhatsApp chat or email to separate verbatim client commitments from vague adjectives, hidden scope clashes, and missing decisions.
            </p>

            <form
              className="hero-composer start"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <label className="field" style={{ marginTop: 0 }}>
                Client message
                <textarea
                  rows={6}
                  placeholder="Paste a client WhatsApp chat, email, or rough brief here…"
                  value={input}
                  maxLength={20000}
                  readOnly={loading}
                  onChange={(e) => {
                    if (
                      JSON.stringify(speakers(e.target.value)) !==
                      JSON.stringify(names)
                    )
                      setClient("");
                    setInput(e.target.value);
                  }}
                />
              </label>

              {trimmed && (
                <div className="prescan-bar" aria-live="polite">
                  <span className="prescan-metric">
                    <span className="mono" style={{ color: "var(--signal)", fontWeight: 600 }}>
                      {clientSpanCount}
                    </span>
                    client {clientSpanCount === 1 ? "span" : "spans"} indexed
                  </span>
                  {builderSpanCount > 0 && (
                    <span className="prescan-metric">
                      <span className="mono" style={{ color: "var(--ink)", fontWeight: 600 }}>
                        {builderSpanCount}
                      </span>
                      builder {builderSpanCount === 1 ? "line" : "lines"} isolated
                    </span>
                  )}
                  {maskedContacts > 0 && (
                    <span className="prescan-metric">
                      <span className="mono" style={{ color: "var(--verified)", fontWeight: 600 }}>
                        {maskedContacts}
                      </span>
                      {maskedContacts === 1 ? "contact" : "contacts"} ready to mask
                    </span>
                  )}
                </div>
              )}

              {input.length >= 18000 && (
                <p className="num" style={{ fontSize: "0.8125rem", color: "var(--ink-3)", marginTop: 4 }}>
                  {20000 - input.length} characters left
                </p>
              )}
              {names.length > 0 && (
                <fieldset className="speaker-fieldset">
                  <legend>Who is the client?</legend>
                  <div className="action-row" style={{ marginTop: 4 }}>
                    {names.map((name) => (
                      <label key={name} className="check-label">
                        <input
                          type="radio"
                          name="client"
                          value={name}
                          checked={name === client}
                          onChange={() => setClient(name)}
                          required
                        />
                        {name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              <div className="composer-bar">
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={hide}
                    disabled={loading}
                    onChange={(e) => setHide(e.target.checked)}
                  />
                  Hide emails and phone numbers first
                </label>
                <button
                  disabled={loading || !input.trim() || (!!names.length && !client)}
                  className="signal"
                >
                  {loading ? "Reviewing…" : error ? "Try again" : "Review request"}
                </button>
              </div>

              <p role="alert">{error}</p>
              {loading && slow && (
                <p role="status" style={{ marginTop: 8, fontSize: "0.875rem", color: "var(--ink-2)" }}>
                  Still reviewing your message.
                </p>
              )}
              <p className="privacy-note">
                {privacy} We don&apos;t store it on a server. Your draft saves locally in this browser before masking.
              </p>
            </form>
          </div>

          <aside className="hero-stage-card" aria-label="Interactive verification preview">
            <div className="stage-card-head">
              <div className="stage-tabs" role="tablist" aria-label="Preview scenarios">
                {STAGE_DEMOS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    role="tab"
                    aria-selected={demoId === d.id}
                    onClick={() => {
                      setDemoId(d.id);
                      setLinkedSpans([]);
                    }}
                  >
                    {d.tab}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="stage-load-btn"
                onClick={() => setInput(demo.message)}
              >
                Load into box
              </button>
            </div>

            <div className="stage-source">
              <div className="stage-caption">{demo.channel}</div>
              {demo.highlights.map((h) => {
                const isLinked = linkedSpans.includes(h.id);
                return (
                  <div
                    key={h.id}
                    className={
                      ("muted" in h && h.muted ? "stage-span muted" : "stage-span") +
                      (isLinked ? " linked" : "")
                    }
                  >
                    <span className="stage-span-id">{h.id}</span>
                    <div>
                      <span>{h.text}</span>
                      {"vague" in h && h.vague && (
                        <span className="stage-flag">{h.vague}</span>
                      )}
                      {"muted" in h && h.muted && (
                        <span className="stage-flag-muted">Builder excluded</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="stage-output">
              <div className="stage-caption">Verified output (hover a line to trace its quote)</div>
              {demo.outputs.map((o) => {
                const isActive = o.spanIds.some((id) => linkedSpans.includes(id));
                return (
                  <div
                    key={o.text}
                    className={isActive ? "stage-out-row active" : "stage-out-row"}
                    onMouseEnter={() => setLinkedSpans(o.spanIds)}
                    onMouseLeave={() => setLinkedSpans([])}
                    onClick={() => setLinkedSpans(o.spanIds)}
                  >
                    <span className={"stamp " + o.kind}>{o.tag}</span>
                    <span>{o.text}</span>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      </section>

      <div className="shell landing-body">
        <section aria-labelledby="samples-heading">
          <div className="section-head">
            <div>
              <h2 id="samples-heading">Inspect a complete brief in one click</h2>
              <p style={{ marginTop: 4, fontSize: "0.9375rem", color: "var(--ink-3)" }}>
                Explore hand-verified reviews with clickable quotes, checklists, and reply round-trips.
              </p>
            </div>
            <Link href="/briefs" className="pillar-link">
              Open Briefs archive
            </Link>
          </div>
          <div className="sample-list examples">
            {examples.map(({ name, review, description }) => (
              <button
                key={name}
                type="button"
                className="sample-item"
                disabled={loading}
                onClick={() => open(start(review))}
              >
                <span className="sample-title">
                  Try the {name.toLowerCase()} example
                </span>
                <span className="sample-desc">{description}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="editorial-band" aria-labelledby="proof-engine-heading">
          <div>
            <h2 id="proof-engine-heading">Every claim carries a receipt</h2>
            <p style={{ marginTop: 8, fontSize: "0.9375rem", color: "var(--ink-2)" }}>
              Instead of guessing a smooth summary, BriefReady runs deterministic checks in code before anything earns a Confirmed stamp.
            </p>
            <div className="editorial-points">
              <div className="editorial-point">
                <h3>Exact UTF-16 offset verification</h3>
                <p>
                  Every client quote binds to a numbered sentence and character offset. Unverified claims downgrade automatically to Unclear.
                </p>
              </div>
              <div className="editorial-point">
                <h3>Automatic builder isolation</h3>
                <p>
                  Paste a full two-way WhatsApp chat and your own suggestions stay muted so they never turn into client commitments.
                </p>
              </div>
              <div className="editorial-point">
                <h3>Drift guard on manual edits</h3>
                <p>
                  Rewriting a confirmed item resets approval and warns you to check that your wording still matches the client&apos;s quote.
                </p>
              </div>
            </div>
          </div>

          <div className="specimen-card" aria-label="Deterministic quote verification specimen">
            <div className="entry-top">
              <h3>Verification ledger specimen</h3>
              <span className="stamp confirmed">Verified in code</span>
            </div>
            <div className="specimen-row">
              <div className="specimen-offsets">
                <span className="mono">Span S5 · UTF-16 [276..328]</span>
                <span className="stamp confirmed">Confirmed</span>
              </div>
              <div>
                <strong>Platform & size:</strong> Android only, 5 screens max, iOS skipped
              </div>
              <blockquote className="quote-block" style={{ marginTop: 0 }}>
                “Actually make it 5 screens max, skip iOS for now, Android only.”
              </blockquote>
            </div>
            <div className="specimen-row">
              <div className="specimen-offsets">
                <span className="mono">Span S1 + S2 · Clash detector</span>
                <span className="stamp unclear">Needs decision</span>
              </div>
              <div>
                <strong>Scope vs deadline:</strong> App like Uber collides with live by Friday asap
              </div>
            </div>
            <div className="action-row">
              <Link href="/how-it-works" className="pillar-link" style={{ marginTop: 0 }}>
                Inspect the 5-stage pipeline
              </Link>
            </div>
          </div>
        </section>

        <section className="editorial-band reverse" aria-labelledby="commons-preview-heading">
          <div className="commons-list">
            {SEED_THREADS.slice(0, 2).map((th) => (
              <article key={th.id} className="surface showcase-card">
                <h3>{th.title}</h3>
                <div className="commons-meta" style={{ marginBottom: 4 }}>
                  <span className="stamp signal-mark">{th.votes} upvotes</span>
                  <span>u/{th.author}</span>
                  <span>{th.role}</span>
                </div>
                <p style={{ fontSize: "0.875rem" }}>{th.takeaways[0]}</p>
                <div className="action-row" style={{ marginTop: 8 }}>
                  {th.sampleRequest && (
                    <button
                      type="button"
                      className="ghost"
                      onClick={() => {
                        setInput(th.sampleRequest!);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      Test prompt in Studio
                    </button>
                  )}
                  <Link href="/commons" className="pillar-link" style={{ marginTop: 0 }}>
                    Read {th.comments.length} replies
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <div>
            <h2 id="commons-preview-heading">Live web + Commons context lens</h2>
            <p style={{ marginTop: 8, fontSize: "0.9375rem", color: "var(--ink-2)" }}>
              Studio automatically matches relevant discussions from Commons and blends them with live search to explain project norms, target audience, and client mindset.
            </p>
            <div className="editorial-points">
              <div className="editorial-point">
                <h3>Strictly separated from client facts</h3>
                <p>
                  Inferred context sits in its own read-only panel inside Brief so it helps you ask smarter questions without polluting confirmed requirements.
                </p>
              </div>
              <div className="editorial-point">
                <h3>Conversational builder & client threads</h3>
                <p>
                  Share real scoping stories or open briefs in natural language. BriefReady scans takeaways automatically for future reviews.
                </p>
              </div>
            </div>
            <div className="action-row" style={{ marginTop: 20 }}>
              <Link href="/commons" className="btn primary">
                Browse Commons
              </Link>
              <Link href="/briefs" className="btn">
                Open Briefs archive
              </Link>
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
    <div className="sample-list examples" style={{ marginTop: 12 }}>
      {examples.map(({ name, review, description }) => (
        <button
          key={name}
          type="button"
          className="sample-item"
          disabled={disabled}
          onClick={() => open(start(review))}
        >
          <span className="sample-title">
            Try the {name.toLowerCase()} example
          </span>
          <span className="sample-desc">{description}</span>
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
    } else {
      setStatus("Couldn’t save to Briefs archive");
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
    } catch {
      setManualCopy({ text, snapshot });
      setStatus("Copy the selected text.");
      requestAnimationFrame(() =>
        document.querySelector<HTMLTextAreaElement>("#copy-text")?.select(),
      );
    }
  }

  return (
    <div className={s ? "shell" : ""}>
      <main id="main" tabIndex={-1}>
        {blocked && (
          <div className="alert-strip" role="alert">
            Saving is off. Browser storage is unavailable.
          </div>
        )}
        {conflict && (
          <div className="alert-strip" role="alert">
            <span>Another tab saved changes. Choose which version to keep.</span>
            <div className="action-row">
              <button onClick={load}>Load other tab</button>
              <button
                className="primary"
                onClick={() => {
                  persist(s, draft, true);
                  setConflict(false);
                }}
              >
                Keep this tab
              </button>
            </div>
          </div>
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
            <div className={status ? "status-bar" : "status-bar-empty"} role="status">
              {status}
            </div>
          </>
        ) : (
          <>
            {s.review.source === "sample" && (
              <div className="summary-strip" style={{ marginBottom: 16 }}>
                <span style={{ fontWeight: 600, fontSize: "0.875rem" }}>
                  Example, written by hand
                </span>
                <button className="ghost" onClick={back}>
                  Back to my message
                </button>
              </div>
            )}

            {s.review.source === "fallback" && (
              <section className="alert-strip" role="alert">
                <div>
                  <strong>Local check mode:</strong> Our AI isn’t available right
                  now. We marked vague words and listed common questions. Nothing
                  is confirmed yet.
                </div>
                <div className="action-row">
                  <button onClick={back}>Try again</button>
                  <button
                    className="ghost"
                    onClick={() => setShowExamples(!showExamples)}
                    aria-expanded={showExamples}
                  >
                    See an example
                  </button>
                </div>
              </section>
            )}
            {s.review.source === "fallback" && showExamples && (
              <div style={{ marginBottom: 24 }}>
                <Examples open={open} />
              </div>
            )}

            <div className="workbench-head">
              <div>
                <h1 ref={heading} tabIndex={-1}>
                  {tab}
                </h1>
              </div>
              <div className="action-row">
                <button onClick={handleSaveArchive}>
                  {archiveId ? "Update archive" : "Save to archive"}
                </button>
                <button className="ghost" onClick={clear}>
                  Start over
                </button>
                {tab === "Review" ? (
                  <button className="primary" onClick={() => navigate("Brief")}>
                    Go to brief
                  </button>
                ) : (
                  <>
                    <div className="segmented" role="group" aria-label="Choose copy format">
                      {(["WhatsApp", "Email", "Markdown"] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          aria-pressed={format === f}
                          onClick={() => {
                            setFormat(f);
                            try {
                              localStorage.setItem(key + ".format", f);
                            } catch {
                              setStatus("Couldn’t save the format");
                            }
                          }}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                    <select
                      className="sr-only"
                      tabIndex={-1}
                      aria-label="Copy format"
                      value={format}
                      onChange={(e) => {
                        const choice = formats.find(
                          (f) => f === e.target.value,
                        );
                        if (!choice) return;
                        setFormat(choice);
                        try {
                          localStorage.setItem(key + ".format", choice);
                        } catch {
                          setStatus("Couldn’t save the format");
                        }
                      }}
                    >
                      {["WhatsApp", "Email", "Markdown"].map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>
                    <button className="primary" onClick={clipboard}>
                      Copy {tab.toLowerCase()}
                    </button>
                  </>
                )}
              </div>
            </div>

            <nav className="workbench-tabs" aria-label="Review pages">
              {tabs.map((name) => (
                <button
                  key={name}
                  aria-current={tab === name ? "page" : undefined}
                  onClick={() => navigate(name)}
                >
                  {name}
                </button>
              ))}
            </nav>

            <div
              className={status || undo ? "status-bar" : "status-bar-empty"}
              role="status"
            >
              {status && <span>{status}</span>}
              {undo && (
                <button
                  className="ghost"
                  onClick={() => update(undo, "Item restored")}
                >
                  Undo
                </button>
              )}
            </div>

            {manualCopy && (
              <label className="field">
                Text to copy
                <textarea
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
              </label>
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
          </>
        )}

        <div className={s ? "" : "shell"} style={s ? undefined : { paddingTop: 0 }}>
          <footer className="site-footer">
            <span>
              BriefReady: Quote-locked client briefs. Saved locally in your browser.
            </span>
            {!blocked && (s || draft) && (
              <button className="danger-ghost" onClick={clear}>
                Delete saved draft
              </button>
            )}
          </footer>
        </div>
      </main>
    </div>
  );
}
