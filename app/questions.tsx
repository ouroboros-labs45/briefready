import { useCallback, useRef, useState } from "react";
import {
  assign,
  approvedReply,
  changed,
  draftReply,
  selectedRound,
  sentQuestions,
  restoreItem,
  approve,
  editQuestion,
  items,
  draftMatches,
  questions,
} from "@/lib/state";
import { clientAnswer, valueOf, evidenceLines } from "@/lib/output";
import type { Props } from "./review";
import type { Question } from "@/lib/contract";

function QuestionRow({
  s,
  update,
  q,
  index,
}: Props & { q: Question; index: number }) {
  const [editing, setEditing] = useState(false);
  return (
    <article className="question-row" id={"question-" + q.id}>
      {editing ? (
        <form
          className="inline-editor"
          onChange={(e) => {
            e.currentTarget.dataset.dirty = "true";
          }}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const field = (key: string) => String(data.get(key)).trim();
            const next = {
              ...q,
              text: field("question"),
              options: q.options.map((o) => ({ ...o, text: field(o.id) })),
            };
            if (!next.text || next.options.some((o) => !o.text)) return;
            update(editQuestion(s, next), "Question saved");
            setEditing(false);
            requestAnimationFrame(() =>
              document
                .getElementById("question-" + q.id)
                ?.querySelector("button")
                ?.focus(),
            );
          }}
        >
          <label className="field">
            Question {index + 1}
            <input name="question" required autoFocus defaultValue={q.text} />
          </label>
          {q.options.map((o) => (
            <label className="field" key={o.id}>
              Option {o.id}
              <input required name={o.id} defaultValue={o.text} />
            </label>
          ))}
          <div className="entry-actions">
            <button className="primary">Save question</button>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setEditing(false);
                requestAnimationFrame(() =>
                  document
                    .getElementById("question-" + q.id)
                    ?.querySelector("button")
                    ?.focus(),
                );
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="entry-top">
            <h3>
              <span className="mono" style={{ color: "var(--signal)", marginRight: 8 }}>
                {index + 1}.
              </span>
              {q.text}
            </h3>
            <div className="action-row">
              <button className="ghost" onClick={() => setEditing(true)}>
                Edit question
              </button>
              <button
                className="danger-ghost"
                onClick={() =>
                  update(
                    {
                      ...s,
                      questions: s.questions.filter((old) => old.id !== q.id),
                    },
                    "Question removed",
                  )
                }
              >
                Remove
              </button>
            </div>
          </div>
          <ul className="option-tiles">
            {q.options.map((o) => (
              <li key={o.id} className="option-tile">
                <span className="mono" style={{ fontWeight: 600, color: "var(--signal)" }}>
                  {o.id}.
                </span>
                <span>{o.text}</span>
              </li>
            ))}
          </ul>
          <p className="question-why">Why this matters: {q.why}</p>
        </>
      )}
    </article>
  );
}

export function Questions({ s, update }: Props) {
  const text = s.replyDraft ?? "";
  const setText = (value: string) => update(draftReply(s, value), "");
  const edit = useRef({ type: "", whole: false });
  const replaced = useRef<typeof s>(undefined);

  const watchEdits = useCallback((box: HTMLTextAreaElement | null) => {
    if (!box) return;
    const before = (e: InputEvent) => {
      const { value, selectionStart, selectionEnd } = box;
      const rest = value.slice(0, selectionStart) + value.slice(selectionEnd);
      edit.current = {
        type: e.inputType,
        whole: !!value.trim() && !rest.trim(),
      };
    };
    box.addEventListener("beforeinput", before);
    return () => box.removeEventListener("beforeinput", before);
  }, []);

  const list = questions(s);
  const [manual, setManual] = useState<Record<number, string>>({});
  const sent = sentQuestions(s);
  const round = selectedRound(s);
  const history = s.history ?? [];
  const matches = draftMatches(s);
  const latest = s.rounds?.length ?? 0;

  const switchRound = (replyRound: number) => {
    setManual({});
    update({ ...s, replyRound }, "");
  };

  return (
    <>
      {s.rounds && (
        <div className="summary-strip" style={{ marginBottom: 16 }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 10, fontSize: "0.875rem", fontWeight: 600 }}>
            <span>Reply round</span>
            <select
              className="compact"
              value={round}
              onChange={(e) => switchRound(Number(e.target.value))}
            >
              {round === 0 && <option value="0">Current questions</option>}
              {s.rounds.map((r, n) => (
                <option key={n} value={n + 1}>
                  Round {n + 1} (
                  {new Date(r.date + "T12:00").toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })}
                  )
                </option>
              ))}
            </select>
          </label>
          {changed(s) && (
            <span style={{ fontSize: "0.8125rem", color: "var(--warn)", fontWeight: 600 }}>
              Changed since you copied. Replies still match the copied version: copy questions again to update.
            </span>
          )}
        </div>
      )}

      <div className="questions-split">
        <section className="question-list">
          {!list.length && (
            <p style={{ padding: "24px 0", fontSize: "0.9375rem", color: "var(--verified)", fontWeight: 600 }}>
              All questions are settled.
            </p>
          )}
          {list.map((q, index) => (
            <QuestionRow key={q.id} q={q} index={index} s={s} update={update} />
          ))}
        </section>

        <section className="surface reply-panel reply">
          <h2>Client’s reply</h2>
          <p style={{ marginTop: 4, fontSize: "0.8125rem", color: "var(--ink-3)" }}>
            Paste replies like 1A, 2B or numbered lines. Approve each answer before it updates the brief.
          </p>
          <label className="field">
            Paste their answer
            <textarea
              id="reply"
              rows={4}
              value={text}
              placeholder="1A, 2B, 3A"
              ref={watchEdits}
              onChange={(e) => {
                const value = e.target.value;
                const { type, whole } = edit.current;
                const other = replaced.current;
                setManual({});
                if (whole || (type.startsWith("history") && other))
                  replaced.current = s;
                if (type.startsWith("history") && other?.replyDraft === value) {
                  const { replyDraft, replyRound, draftQuestions } = other;
                  update({ ...s, replyDraft, replyRound, draftQuestions }, "");
                } else update(draftReply(s, value, whole), "");
              }}
            />
          </label>

          {text && latest > round && (
            <p style={{ fontSize: "0.8125rem", marginBottom: 12 }}>
              {round ? "Reply for round " + round : "Reply from before copying"}.{" "}
              <button className="ghost" onClick={() => switchRound(latest)}>
                Match to round {latest}
              </button>
            </p>
          )}

          {matches.map(
            ({ raw, question: matched, reply: answer, unclear }, n) => {
              const question = matched ?? sent.find((q) => q.id === manual[n]);
              const reply =
                answer ??
                (question && assign(raw, question, sent.indexOf(question) + 1));
              if (!reply || !question)
                return (
                  <div className="reply-match" key={n}>
                    <p className="drift-note">
                      {unclear ? "Not a clear answer" : "Unmatched"}: {raw}
                    </p>
                    {sent.some((q) => assign(raw, q)) && (
                      <label className="field">
                        Choose a question
                        <select
                          value={manual[n] ?? ""}
                          onChange={(e) =>
                            setManual({ ...manual, [n]: e.target.value })
                          }
                        >
                          <option value="">Choose…</option>
                          {sent.map(
                            (q, i) =>
                              assign(raw, q) && (
                                <option key={q.id} value={q.id}>
                                  {i + 1}. {q.text}
                                </option>
                              ),
                          )}
                        </select>
                      </label>
                    )}
                  </div>
                );
              const deleted = s.deleted.includes(question.itemId);
              const item = items(restoreItem(s, question.itemId)).find(
                (i) => i.id === question.itemId,
              )!;
              const accepted = approvedReply(s, question, reply);
              return (
                <article className="reply-match" key={n}>
                  <div style={{ fontWeight: 600, fontSize: "0.875rem", color: "var(--ink)" }}>
                    <span className="mono" style={{ color: "var(--signal)", marginRight: 6 }}>
                      {raw}
                    </span>
                    {question.text}
                  </div>
                  <p style={{ marginTop: 4, fontSize: "0.875rem" }}>
                    {reply.optionId && reply.optionId + ". "}
                    {clientAnswer(reply.answer)}
                  </p>
                  {deleted ? (
                    <div className="entry-actions">
                      <span style={{ fontSize: "0.8125rem", color: "var(--ink-3)" }}>
                        This item was deleted.
                      </span>
                      <button
                        onClick={() =>
                          update(restoreItem(s, item.id), "Item restored")
                        }
                      >
                        Restore item
                      </button>
                    </div>
                  ) : accepted ? (
                    <div style={{ marginTop: 8 }}>
                      <strong
                        className="stamp confirmed"
                        tabIndex={-1}
                        ref={(node) => {
                          if (node && document.activeElement === document.body)
                            node.focus();
                        }}
                      >
                        Approved
                      </strong>
                    </div>
                  ) : (
                    <>
                      {item.value && (
                        <div style={{ marginTop: 6, fontSize: "0.8125rem", color: "var(--ink-3)" }}>
                          Current: {valueOf(item)}{" "}
                          {item.label === "decision" && "(Decided by you)"}
                          {evidenceLines(item).map((line, i) => (
                            <blockquote className="quote-block" key={i}>
                              {line}
                            </blockquote>
                          ))}
                        </div>
                      )}
                      <div className="entry-actions">
                        <button
                          className="signal"
                          onClick={() => {
                            if (
                              item.evidence &&
                              !window.confirm(
                                "Replace the previous answer with this reply?",
                              )
                            )
                              return;
                            update(
                              approve(s, item, question, reply, round),
                              "Answer approved",
                            );
                          }}
                        >
                          {item.value ? "Use reply" : "Approve answer"}
                        </button>
                        {item.value && (
                          <button
                            className="ghost"
                            onClick={() => {
                              setManual({});
                              setText(
                                matches
                                  .filter((_, i) => i !== n)
                                  .map((m) => m.raw)
                                  .join(", "),
                              );
                              document.querySelector("textarea")?.focus();
                            }}
                          >
                            Keep current
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </article>
              );
            },
          )}

          {history.length > 0 && (
            <div className="reply-log">
              <h3>What changed</h3>
              {history.map(({ question, reply, previous, round: r }, n) => (
                <div className="reply-match" key={n}>
                  <div style={{ fontWeight: 600, fontSize: "0.8125rem", color: "var(--ink)" }}>
                    {r ? "Round " + r : "Before copying"}: {question.text}
                  </div>
                  <p style={{ fontSize: "0.8125rem", marginTop: 2 }}>
                    {previous} to {clientAnswer(reply.answer)}
                  </p>
                  <p style={{ fontSize: "0.75rem", color: "var(--ink-3)", marginTop: 2 }}>
                    Reply: “{reply.replyQuote}”
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
