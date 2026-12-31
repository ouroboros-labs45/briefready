"use client";
import { useState, useEffect, useRef } from "react";
import { sample } from "@/lib/sample";
import { getReview } from "@/lib/engine";
import { mask } from "@/lib/input";
import { restore, start, type State } from "@/lib/state";
import { copy, formats } from "@/lib/output";
import { Brief, ReviewScreen } from "./review";
import { Questions } from "./questions";

const key = "briefready.v1";
const tabs = ["Review", "Brief", "Checklist", "Questions"];
function Start({ open }: { open: (s: State) => void }) {
  const [input, setInput] = useState("");
  const [hide, setHide] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    const text = hide ? mask(input) : input;
    setInput(text);
    setLoading(true);
    setError("");
    try {
      open(start(await getReview(text)));
    } catch {
      setError("We couldn’t review this message. Your text is still here.");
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
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const choice = formats.find(
          (f) => f === localStorage.getItem(key + ".format"),
        );
        if (choice) setFormat(choice);
        const saved = restore(localStorage.getItem(key));
        if (saved) setState(saved);
      } catch {
        setStatus("Browser storage unavailable");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (reviewing) heading.current?.focus();
    else if (reset) document.querySelector("textarea")?.focus();
  }, [tab, reviewing, reset]);
  function update(next: State, message: string) {
    setUndo(message === "Item deleted" ? s : undefined);
    if (message === "Item deleted")
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>("aside button")?.focus(),
      );
    setState(next);
    if (message === "Item restored") heading.current?.focus();
    setStatus(message);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setStatus("Couldn’t save in this browser");
    }
  }
  function clear() {
    try {
      localStorage.removeItem(key);
      localStorage.removeItem(key + ".format");
      setFormat("WhatsApp");
    } catch {
      setStatus("Couldn’t delete saved data");
      return;
    }
    setState(undefined);
    setUndo(undefined);
    setTab("Review");
    setReset(reset + 1);
    setStatus("Saved data deleted");
  }
  function navigate(name: string) {
    setTab(name);
    setStatus("");
  }
  async function clipboard() {
    if (!s) return;
    try {
      await navigator.clipboard.writeText(copy(s, tab, format));
      setStatus(format + " copied");
    } catch {
      setStatus("Copy failed. Allow clipboard access and try again.");
    }
  }
  return (
    <main>
      <header>
        <strong>BriefReady</strong>
        {s && <button onClick={clear}>Start over</button>}
        <button onClick={clear}>Delete saved data</button>
      </header>
      {!s ? (
        <>
          <Start key={reset} open={(next) => update(next, "Review ready")} />
          <aside role="status">{status}</aside>
        </>
      ) : (
        <>
          {s.review.source === "fallback" && (
            <p role="alert">
              The AI could not read this. These are standard questions.
            </p>
          )}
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
          <aside role="status">
            {status}
            {undo && (
              <button onClick={() => update(undo, "Item restored")}>
                Undo
              </button>
            )}
          </aside>
          {tab === "Review" ? (
            <ReviewScreen s={s} update={update} />
          ) : tab === "Questions" ? (
            <Questions s={s} update={update} />
          ) : (
            <Brief
              key={tab}
              s={s}
              update={update}
              checklist={tab === "Checklist"}
            />
          )}
        </>
      )}
    </main>
  );
}
