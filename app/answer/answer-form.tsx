"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  clean,
  decodeLink,
  replyText,
  type Answer,
  type Decoded,
  type LinkQuestion,
} from "@/lib/link";

// The fragment is read here, in the browser. It is never in the path or query.
const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};
const readHash = () => window.location.hash;

export function AnswerForm() {
  const hash = useSyncExternalStore(subscribe, readHash, () => null);
  // Decoding is async. Keep the hash it was for, so a changed link never shows the old one.
  const [decoded, setDecoded] = useState<{ hash: string; result: Decoded }>();
  useEffect(() => {
    if (hash === null) return;
    let live = true;
    void decodeLink(hash).then((result) => {
      if (live) setDecoded({ hash, result });
    });
    return () => {
      live = false;
    };
  }, [hash]);
  const result =
    hash !== null && decoded?.hash === hash ? decoded.result : null;

  if (result === null)
    return (
      <Shell>
        <p>Opening your questions…</p>
      </Shell>
    );
  if (!result.ok)
    return (
      <Shell>
        <p className="answer-error" role="alert">
          {result.message}
        </p>
      </Shell>
    );
  // Keyed by the link, so answers from one link never carry over to another.
  return <Sheet key={hash} questions={result.questions} round={result.round} />;
}

function Sheet({
  questions,
  round,
}: {
  questions: LinkQuestion[];
  round: number;
}) {
  const [answers, setAnswers] = useState<(Answer | undefined)[]>([]);
  const [copied, setCopied] = useState("");
  const [copyFailed, setCopyFailed] = useState(false);
  const { text, left } = replyText(round, questions, answers);
  const setAnswer = (n: number, next: Answer) => {
    setCopied("");
    setCopyFailed(false);
    setAnswers((prev) => questions.map((_, i) => (i === n ? next : prev[i])));
  };
  const answered = questions.length - left;
  const whatsapp = "https://wa.me/?text=" + encodeURIComponent(text);

  async function copyAnswers() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Copied. Paste it into your chat.");
      setCopyFailed(false);
    } catch {
      setCopied("");
      setCopyFailed(true);
    }
  }

  return (
    <Shell round={round}>
      <h1>A few questions about your project</h1>
      <p>Your answers stay on this page until you send them.</p>
      <p>Pick one choice or skip a question. Choose the last option to type.</p>
      <form onSubmit={(e) => e.preventDefault()}>
        {questions.map((q, n) => {
          const answer = answers[n];
          const name = "question-" + n;
          const other = q.options.at(-1)!.id;
          const typing = answer?.choice === other;
          return (
            <fieldset className="answer-card" key={n}>
              <legend>
                {n + 1}. {q.text}
              </legend>
              {q.options.map((o) => (
                <label className="answer-choice" key={o.id}>
                  <input
                    type="radio"
                    name={name}
                    value={o.id}
                    checked={answer?.choice === o.id}
                    onChange={() => setAnswer(n, { ...answer, choice: o.id })}
                  />
                  <span>
                    <b>{o.id}.</b> {o.text}
                  </span>
                </label>
              ))}
              {typing && (
                <label className="answer-typed">
                  Or type your answer
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={answer?.typed ?? ""}
                    // One line: a pasted line break becomes a space, as the client sees it.
                    onChange={(e) =>
                      setAnswer(n, {
                        choice: other,
                        typed: clean(e.target.value.replace(/[\r\n]+/g, " ")),
                      })
                    }
                  />
                </label>
              )}
            </fieldset>
          );
        })}
      </form>
      <section className="answer-send">
        <label>
          Your reply
          <textarea
            readOnly
            rows={Math.max(3, text.split("\n").length)}
            value={answered ? text : ""}
            id="answer-text"
          />
        </label>
        <p>
          {left === 0
            ? "All questions answered."
            : `${left} ${left === 1 ? "question is" : "questions are"} still open and will be left out.`}
        </p>
        <button type="button" onClick={copyAnswers} disabled={!answered}>
          Copy my answers
        </button>
        {copied && <p role="status">{copied}</p>}
        {copyFailed && (
          <p role="status">
            Copying is blocked here. Select the text above and copy it.
          </p>
        )}
      </section>
      <div className="answer-actions">
        <strong aria-live="polite">
          {answered} of {questions.length} answered
        </strong>
        {answered ? (
          <a
            className="answer-button"
            href={whatsapp}
            rel="noopener noreferrer"
          >
            Send on WhatsApp
          </a>
        ) : (
          <span className="answer-button answer-off" aria-disabled="true">
            Send on WhatsApp
          </span>
        )}
      </div>
    </Shell>
  );
}

function Shell({
  children,
  round,
}: {
  children: React.ReactNode;
  round?: number;
}) {
  return (
    <main className="answer-page">
      <header className="answer-head">
        <strong>BriefReady</strong>
        {round && <span>Round {round}</span>}
      </header>
      {children}
    </main>
  );
}
