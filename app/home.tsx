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
import { speakers } from "@/lib/split";
import { getReview } from "@/lib/engine";
import { mask } from "@/lib/input";
import { copied, questions, restore, start, type State } from "@/lib/state";
import { copy, formats } from "@/lib/output";
import { saveToArchive } from "@/lib/workspace";
import { Brief, ReviewScreen } from "./review";
import { Questions } from "./questions";
import { confirmLeave, dirtyEditor, returnOffset } from "./editor";

const key = "briefready.v1";
const draftKey = key + ".draft";
const tabs = ["Review", "Brief", "Checklist", "Questions"];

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
  const names = speakers(input);
  const [hide, setHide] = useState(true);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);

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
    <div>
      <section className="intake-hero">
        <h1>No quote, no fact.</h1>
        <p className="intake-lead">
          Paste a messy client chat or email to separate verbatim requirements from vague wording, clashes, and missing decisions.
        </p>
      </section>

      <div className="intake-grid">
        <form
          className="surface composer-frame start"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label className="field" style={{ marginTop: 0 }}>
            Client message
            <textarea
              rows={8}
              placeholder="Paste a WhatsApp thread, email, or brief here…"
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
          {input.length >= 18000 && (
            <p className="num" style={{ fontSize: "0.8125rem", color: "var(--ink-3)", marginTop: 4 }}>
              {20000 - input.length} characters left
            </p>
          )}
          {names.length > 0 && (
            <fieldset
              style={{
                margin: "12px 0",
                padding: "12px 14px",
                border: "1px solid var(--line-strong)",
                borderRadius: "var(--r-control)",
                background: "var(--recess)",
              }}
            >
              <legend style={{ fontWeight: 600, fontSize: "0.875rem", padding: "0 4px" }}>
                Who is the client?
              </legend>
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
              className="primary"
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

        <aside className="surface specimen-panel" aria-label="How quote verification works">
          <h3>Live evidence proof</h3>
          <p style={{ marginTop: 4, fontSize: "0.875rem", color: "var(--ink-3)" }}>
            Every claim must bind to exact character offsets in the client’s own words.
          </p>
          <div className="specimen-sample">
            Build a <mark className="dashed">modern</mark>{" "}
            <mark>website</mark> <mark className="dashed">quickly</mark> for my
            bakery.
          </div>
          <div className="specimen-rows">
            <div className="specimen-row">
              <span className="stamp confirmed">Confirmed</span>
              <span>Deliverable is a bakery website (quoted verbatim)</span>
            </div>
            <div className="specimen-row">
              <span className="stamp unclear">Unclear</span>
              <span>“modern” visual style and “quickly” launch target</span>
            </div>
            <div className="specimen-row">
              <span className="stamp missing">Missing</span>
              <span>Page list, who supplies copy/photos, and sign-off rules</span>
            </div>
          </div>
        </aside>
      </div>

      <section className="sample-strip" aria-labelledby="samples-heading">
        <h2 id="samples-heading">Start from a real-world example</h2>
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

      <section className="pillar-strip" aria-label="BriefReady workspace capabilities">
        <div className="pillar-cell">
          <h3>Multi-brief local archive</h3>
          <p>
            Save active client reviews side by side in your browser with confirmation counts and clash flags, no login required.
          </p>
          <Link href="/briefs" className="pillar-link">
            Open Briefs archive
          </Link>
        </div>
        <div className="pillar-cell">
          <h3>Zero-money Anti-LARP Commons</h3>
          <p>
            Browse field notes by client type, load reusable scope playbooks into Studio, and read verified open briefs with zero rate flexing.
          </p>
          <Link href="/commons" className="pillar-link">
            Explore Commons
          </Link>
        </div>
        <div className="pillar-cell">
          <h3>Deterministic verification gates</h3>
          <p>
            Inspect how speaker isolation, prompt-injection blocking, negation checks, and clash rules guard every brief.
          </p>
          <Link href="/how-it-works" className="pillar-link">
            Inspect verification gates
          </Link>
        </div>
      </section>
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
    <div className="shell">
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
                    <select
                      className="compact"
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
      </main>
    </div>
  );
}
