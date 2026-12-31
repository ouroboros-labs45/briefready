"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { sample } from "@/lib/sample";
import { getReview } from "@/lib/engine";
import { mask } from "@/lib/input";
import { copied, restore, start, type State } from "@/lib/state";
import { copy, formats } from "@/lib/output";
import { Brief, ReviewScreen } from "./review";
import { Questions } from "./questions";

const key = "briefready.v1";
const draftKey = key + ".draft";
const tabs = ["Review", "Brief", "Checklist", "Questions"];
function Start({
  open,
  input,
  setInput,
}: {
  open: (s: State) => void;
  input: string;
  setInput: (value: string) => void;
}) {
  const [hide, setHide] = useState(true);
  const [loading, setLoading] = useState(false);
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
    setLoading(true);
    setError("");
    try {
      const review = await getReview(text);
      if (active.current) open(start(review));
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "We couldn’t review this message. Your text is still here.",
      );
      setLoading(false);
    }
  }
  return (
    <form
      className="start"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h1>No quote, no fact.</h1>
      <p>Turn a client’s message into a brief, checklist and questions.</p>
      <label>
        Client message
        <textarea
          rows={9}
          placeholder="Paste your client’s request here…"
          value={input}
          maxLength={20000}
          readOnly={loading}
          onChange={(e) => setInput(e.target.value)}
        />
      </label>
      {input.length >= 18000 && (
        <small>{20000 - input.length} characters left</small>
      )}
      <label className="mask">
        <input
          type="checkbox"
          checked={hide}
          disabled={loading}
          onChange={(e) => setHide(e.target.checked)}
        />
        Hide emails and phone numbers first
      </label>
      <small>
        Google&apos;s Gemini reads your message. On its free plan Google may use it to improve its products, so leave out private details. We don&apos;t store it. Your review stays in this browser.
      </small>
      <p role="alert">{error}</p>
      <div className="actions">
        <button disabled={loading || !input.trim()} className="primary">
          {loading ? "Reviewing…" : error ? "Try again" : "Review request"}
        </button>
        <button
          disabled={loading}
          type="button"
          onClick={() => open(start(sample))}
        >
          Try the bakery example
        </button>
      </div>
    </form>
  );
}

export default function Home() {
  const [s, setState] = useState<State>();
  const [tab, setTab] = useState("Review");
  const [format, setFormat] = useState<(typeof formats)[number]>("WhatsApp");
  const [status, setStatus] = useState("");
  const [undo, setUndo] = useState<State>();
  const [reset, setReset] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const reviewing = Boolean(s);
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
      setState(next);
      setDraft(next ? "" : (lastDraft.current ?? "").slice(0, 20000));
      setFormat(
        formats.find((f) => f === localStorage.getItem(key + ".format")) ??
          "WhatsApp",
      );
      setConflict(false);
      setUndo(undefined);
      setStatus("");
      setTab("Review");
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
    window.addEventListener("storage", external);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", external);
      window.removeEventListener("beforeunload", warn);
    };
  }, [load]);
  useEffect(() => {
    if (reviewing) heading.current?.focus();
    else if (reset) document.querySelector("textarea")?.focus();
  }, [tab, reviewing, reset]);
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
    if (message === "Item restored") heading.current?.focus();
    setStatus(message);
    persist(next, "");
  }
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
        localStorage.removeItem(draftKey);
        lastDraft.current = null;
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
    setState(undefined);
    setDraft("");
    setConflict(false);
    setFormat("WhatsApp");
    setUndo(undefined);
    setTab("Review");
    setReset((n) => n + 1);
  }
  function navigate(name: string) {
    if (
      name !== tab &&
      document.querySelector(".split form,article form") &&
      !window.confirm("Leave this editor and discard your unsaved changes?")
    )
      return;
    setTab(name);
    setUndo(undefined);
    setStatus("");
  }
  async function clipboard() {
    if (!s) return;
    try {
      await navigator.clipboard.writeText(copy(s, tab, format));
      if (tab === "Questions") update(copied(s), format + " copied");
      else setStatus(format + " copied");
    } catch {
      setStatus("Copy failed. Allow clipboard access and try again.");
    }
  }
  return (
    <div className="page">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header>
        <strong>BriefReady</strong>
        {(s || draft) && <button onClick={clear}>Start over</button>}
      </header>
      {s && (
        <nav aria-label="Review pages">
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
      )}
      <main id="main" tabIndex={-1}>
        {blocked && (
          <p role="alert">Saving is off. Browser storage is unavailable.</p>
        )}
        {conflict && (
          <div role="alert">
            Another tab saved changes. Choose which version to keep.
            <button onClick={load}>Load other tab</button>
            <button
              onClick={() => {
                persist(s, draft, true);
                setConflict(false);
              }}
            >
              Keep this tab
            </button>
          </div>
        )}
        {!s ? (
          <>
            <Start
              key={reset}
              input={draft}
              setInput={(value) => {
                setDraft(value);
                persist(undefined, value);
              }}
              open={(next) => {
                setDraft("");
                update(
                  next,
                  next.review.source === "fallback" ? "" : "Review ready",
                );
              }}
            />
            <div role="status">{status}</div>
          </>
        ) : (
          <>
            {s.review.source === "fallback" && (
              <p role="alert">
                The AI could not read this. These are standard questions.
              </p>
            )}
            <div className="row">
              <h1 ref={heading} tabIndex={-1}>
                {tab}
              </h1>
              {tab === "Review" ? (
                <button className="primary" onClick={() => navigate("Brief")}>
                  Go to brief
                </button>
              ) : (
                <div className="actions">
                  <select
                    aria-label="Copy format"
                    value={format}
                    onChange={(e) => {
                      const choice = formats.find((f) => f === e.target.value);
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
                </div>
              )}
            </div>
            <div role="status">
              {status}
              {undo && (
                <button onClick={() => update(undo, "Item restored")}>
                  Undo
                </button>
              )}
            </div>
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
      </main>
      {!blocked && (s || draft) && (
        <footer>
          Saved only in this browser. <button onClick={clear}>Delete</button>
        </footer>
      )}
    </div>
  );
}
