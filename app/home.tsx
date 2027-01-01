"use client";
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
import { encodeLink, linkFits } from "@/lib/link";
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
  const [hide, setHide] = useState(true);
  // Show the names as they will be sent, so masking never changes the client.
  const people = (value: string, masked = hide) =>
    speakers(masked ? mask(value) : value);
  const names = people(input);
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
      <div className="intro">
        <h1>No quote, no fact.</h1>
        <p>
          Check the client’s exact words. Get an editable brief, a checklist and
          questions to send back.
        </p>
      </div>
      <div className="compose">
        <label>
          Client message
          <textarea
            rows={6}
            placeholder="Paste your client’s request here…"
            value={input}
            maxLength={20000}
            readOnly={loading}
            onChange={(e) => {
              if (
                JSON.stringify(people(e.target.value)) !== JSON.stringify(names)
              )
                setClient("");
              setInput(e.target.value);
            }}
          />
        </label>
        {input.length >= 18000 && (
          <small>{20000 - input.length} characters left</small>
        )}
        {names.length > 0 && (
          <fieldset>
            <legend>Who is the client?</legend>
            {names.map((name) => (
              <label key={name} className="mask">
                <input
                  type="radio"
                  name="client"
                  value={name}
                  disabled={loading}
                  checked={name === client}
                  onChange={() => setClient(name)}
                  required
                />
                {name}
              </label>
            ))}
          </fieldset>
        )}
        <label className="mask">
          <input
            type="checkbox"
            checked={hide}
            disabled={loading}
            onChange={(e) => {
              const next = e.target.checked;
              if (JSON.stringify(people(input, next)) !== JSON.stringify(names))
                setClient("");
              setHide(next);
            }}
          />
          Mask emails and phone numbers
        </label>
        <small>
          {privacy} Our server doesn’t save your message. This browser saves
          your draft before masking. Check for details the mask may miss.
        </small>
        <p role="alert">{error}</p>
        <div className="actions">
          <button
            disabled={loading || !input.trim() || (!!names.length && !client)}
            className="primary"
          >
            {loading ? "Reviewing…" : error ? "Try again" : "Review request"}
          </button>
        </div>
        {loading && slow && <p role="status">Still reviewing your message.</p>}
      </div>
      <aside className="preview paper">
        <b>Example · after your approval</b>
        <p>
          “Build a <mark className="dashed">modern</mark> <mark>website</mark>{" "}
          <mark className="dashed">quickly</mark> for my bakery.”
        </p>
        <div>
          <span className="stamp confirmed">Confirmed</span>
          <span>A website for a bakery</span>
        </div>
        <div>
          <span className="stamp unclear">Unclear</span>
          <span>How soon is “quickly”?</span>
        </div>
        <div>
          <span className="stamp missing">Missing</span>
          <span>Show the menu or take orders?</span>
        </div>
        <strong>The model reads. Code checks. You decide.</strong>
        <small>
          We check quotes against the message. You approve what they mean.
        </small>
      </aside>
      <Examples open={open} disabled={loading} />
    </form>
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
    <div className="examples">
      {examples.map(({ name, review, description }) => (
        <div key={name}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => open(start(review))}
          >
            Try the {name.toLowerCase()} example
          </button>
          <small>{description}</small>
        </div>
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
    const timer = window.setTimeout(() => {
      // On a slow phone people paste before the page is ready. Keep that text.
      const typed =
        document.querySelector<HTMLTextAreaElement>(".start textarea")?.value;
      load();
      if (typed?.trim()) setDraft(typed);
    }, 0);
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
    else if (reset > 1)
      document.querySelector("textarea")?.focus({ preventScroll: true });
    if (reset) window.scrollTo(0, window.history.state?.y ?? 0);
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
    if (s && dirtyEditor() && !confirmLeave()) return;
    if (!s) position.current = visit("Review");
    else replaceTab("Review");
    if (next.review.source === "fallback") setDraft(next.review.text);
    else if (next.review.source !== "sample") setDraft("");
    setShowExamples(false);
    setTab("Review");
    setReset((n) => n + 1);
    update(next, "");
  }
  function back() {
    if (dirtyEditor() && !confirmLeave()) return;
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
  // Clipboard permissions can resolve after more typing, a tab change or Start over.
  const latest = useRef(s);
  useLayoutEffect(() => {
    latest.current = s;
  }, [s]);
  // `link`: the client answer link. It copies the same numbered round as the questions.
  async function clipboard(changes?: string, link = false) {
    if (!s) return;
    if (dirtyEditor()) {
      setStatus("Save or cancel your edits before copying.");
      document.querySelector<HTMLElement>("form[data-dirty] input")?.focus();
      return;
    }
    const snapshot = !changes && tab === "Questions" ? questions(s) : undefined;
    const label = link ? "Client link copied" : format + " copied";
    if (link) {
      if (!snapshot?.length || !linkFits(snapshot)) {
        setStatus("This list is too long for a link. Copy questions instead.");
        return;
      }
    }
    // The round this copy creates (or the latest one, when nothing changed).
    const round = (snapshot ? copied(s, undefined, snapshot) : s).rounds?.length ?? 0;
    const text = link ? null : (changes ?? copy(s, tab, format));
    if (text !== null && !text.trim()) return;
    // The link is made now, and the clipboard gets a promise for it. Safari
    // then accepts the write inside the click, where it must happen.
    const linkText =
      link && snapshot
        ? encodeLink(round, snapshot).then((fragment) => {
            if (!fragment) throw new Error("too long");
            return "A few quick questions about your project:\n" + window.location.origin + "/answer#" + fragment;
          })
        : null;
    try {
      if (linkText && typeof ClipboardItem !== "undefined")
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": linkText.then((t) => new Blob([t], { type: "text/plain" })),
          }),
        ]);
      else if (linkText) await navigator.clipboard.writeText(await linkText);
      else await navigator.clipboard.writeText(text ?? "");
      const current = latest.current;
      if (current?.review !== s.review) return;
      setManualCopy(undefined);
      if (snapshot) update(copied(current, undefined, snapshot), label);
      else setStatus(changes ? "Changes copied" : label);
    } catch {
      if (latest.current?.review !== s.review) return;
      const shown = linkText ? await linkText.catch(() => null) : (text ?? "");
      if (shown === null) {
        setStatus("This list is too long for a link. Copy questions instead.");
        return;
      }
      setManualCopy({ text: shown, snapshot });
      setStatus("Copy the selected text.");
      requestAnimationFrame(() =>
        document.querySelector<HTMLTextAreaElement>("#copy-text")?.select(),
      );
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
              // The first load keeps the same box, so an early paste is not lost.
              key={Math.max(reset, 1)}
              privacy={privacy}
              input={draft}
              setInput={(value) => {
                setDraft(value);
                persist(undefined, value);
              }}
              open={open}
            />
            <div role="status">{status}</div>
          </>
        ) : (
          <>
            {s.review.source === "sample" && (
              <div className="row sample-note">
                <b>Example, written by hand</b>
                <button onClick={back}>Back to my message</button>
              </div>
            )}
            {s.review.source === "fallback" && (
              <section className="screen-only">
                <p role="alert">
                  Our AI isn’t available right now. We marked vague words and
                  listed common questions. Nothing is confirmed yet. Try again
                  shortly.
                </p>
                <div className="actions">
                  <button onClick={back}>Try again</button>
                  <button
                    onClick={() => setShowExamples(!showExamples)}
                    aria-expanded={showExamples}
                  >
                    See an example
                  </button>
                </div>
                {showExamples && <Examples open={open} />}
              </section>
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
                <div className={tab === "Checklist" ? "actions" : "actions share-actions"}>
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
                  <button
                    className="primary"
                    onClick={() => void clipboard()}
                    disabled={tab === "Questions" && !questions(s).length}
                  >
                    Copy {tab.toLowerCase()}
                  </button>
                  {tab === "Brief" && (
                    <button className="secondary" onClick={() => window.print()}>
                      Print or save as PDF
                    </button>
                  )}
                  {tab === "Questions" && (
                    <button
                      className="secondary"
                      aria-describedby="link-note"
                      onClick={() => void clipboard(undefined, true)}
                      disabled={
                        !questions(s).length || !linkFits(questions(s))
                      }
                    >
                      Copy client link
                    </button>
                  )}
                  {tab === "Questions" && (
                    <p id="link-note" className="link-note">
                      Anyone with this link can read these questions.
                    </p>
                  )}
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
            {manualCopy && (
              <label className="screen-only">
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
              <ReviewScreen
                navigate={navigate}
                key={reset}
                s={s}
                update={update}
              />
            ) : tab === "Questions" ? (
              <Questions
                key={reset}
                s={s}
                update={update}
                copyLog={clipboard}
                navigate={navigate}
              />
            ) : (
              <Brief
                navigate={navigate}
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
