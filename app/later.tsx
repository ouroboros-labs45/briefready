import { useMemo, useRef, useState } from "react";
import { compareLater } from "@/lib/later";
import { evidenceLines } from "@/lib/output";
import type { State } from "@/lib/state";

export function LaterRequest({ s }: { s: State }) {
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const result = useMemo(
    () => (submitted ? compareLater(s, submitted) : undefined),
    [s, submitted],
  );
  return (
    <details className="later-request screen-only">
      <summary>Compare a later request</summary>
      <p>
        Check the client’s new words against approved points. This stays on this
        screen and won’t change the brief.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitted(message);
          requestAnimationFrame(() => {
            notice.current?.focus({ preventScroll: true });
            notice.current?.scrollIntoView({ block: "start" });
          });
        }}
      >
        <label>
          Later client message
          <textarea
            rows={3}
            ref={box}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setSubmitted("");
            }}
          />
        </label>
        <button className="primary" disabled={!message.trim()}>
          Compare with brief
        </button>
        {message && (
          <button
            type="button"
            aria-label="Clear message"
            onClick={() => {
              setMessage("");
              setSubmitted("");
              box.current?.focus();
            }}
          >
            Clear
          </button>
        )}
      </form>
      {result?.error && (
        <p ref={notice} tabIndex={-1} role="alert">
          {result.error}
        </p>
      )}
      {result?.rows && (
        <>
          <p role="status" tabIndex={-1} ref={notice}>
            Check the meaning of each match.
          </p>
          <ol>
            {result.rows.map(({ text, label, previous }, index) => (
              <li key={index}>
                <div>
                  <strong>{label}</strong>
                  <blockquote>{text}</blockquote>
                </div>
                <div>
                  {previous ? (
                    <>
                      <b>Approved · {previous.topic}</b>
                      <p>{previous.value}</p>
                      {evidenceLines(previous).map((line, n) => (
                        <blockquote key={n}>{line}</blockquote>
                      ))}
                    </>
                  ) : (
                    <p>No clear match in the approved brief.</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </details>
  );
}
