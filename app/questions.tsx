import { useCallback, useRef, useState } from "react";
import {
  assign,
  reassign,
  approvedReply,
  changed,
  draftReply,
  selectedRound,
  replyRound,
  roundExists,
  sentQuestions,
  restoreItem,
  approve,
  editQuestion,
  items,
  draftMatches,
  questions,
} from "@/lib/state";
import {
  clientAnswer,
  copyChanges,
  previousValue,
  earlierEvidence,
  roundName,
  valueOf,
  evidenceLines,
  questionLines,
} from "@/lib/output";
import { linkFits } from "@/lib/link";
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
    <article id={"question-" + q.id}>
      {editing ? (
        <form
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
          <label>
            Question {index + 1}
            <input name="question" required autoFocus defaultValue={q.text} />
          </label>
          {q.options.map((o) => (
            <label key={o.id}>
              Option {o.id}
              <input
                required
                name={o.id}
                defaultValue={o.text}
                readOnly={o === q.options.at(-1)}
              />
            </label>
          ))}
          <small>The last option always leaves the answer open.</small>
          <button className="primary">Save question</button>{" "}
          <button
            type="button"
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
        </form>
      ) : (
        <>
          <h3>
            {index + 1}. {q.text}
          </h3>
          {q.options.map((o) => (
            <p className="option" key={o.id}>
              <b>{o.id}.</b> {o.text}
            </p>
          ))}
          <small>
            <b>Why ask?</b> {q.why}
          </small>
          <div>
            <button onClick={() => setEditing(true)}>Edit question</button>{" "}
            <button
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
        </>
      )}
    </article>
  );
}
export function Questions({
  s,
  update,
  copyLog,
  navigate,
}: Props & {
  copyLog: (text: string) => void;
  navigate: (tab: string) => void;
}) {
  const text = s.replyDraft ?? "";
  const setText = (value: string) => update(draftReply(s, value), "");
  const edit = useRef({ type: "", whole: false });
  const replaced = useRef<typeof s>(undefined);
  // A round picked by hand is meant for the next paste.
  const picked = useRef(false);
  // React's own onBeforeInput misses pasted text in some browsers.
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
  const [showSnapshot, setShowSnapshot] = useState(false);
  const [manual, setManual] = useState<Record<number, string>>({});
  const sent = sentQuestions(s);
  const round = selectedRound(s);
  const history = s.history ?? [];
  const [filter, setFilter] = useState<number>();
  const shown = history.filter(
    (h) => filter === undefined || h.round === filter,
  );
  const rounds = [...new Set(history.map((h) => h.round))].sort(
    (a, b) => b - a,
  );
  const [adjust, setAdjust] = useState<number>();
  const matches = draftMatches(s);
  const asked = replyRound(text);
  const latest = s.rounds?.length ?? 0;
  const switchRound = (replyRound: number) => {
    setManual({});
    setAdjust(undefined);
    picked.current = true;
    update({ ...s, replyRound }, "");
  };
  return (
    <>
      <div className="row question-guide">
        <p>Only questions and choices are copied. You send them.</p>
        <a
          className="reply-link"
          href="#reply"
          onClick={(e) => {
            e.preventDefault();
            const field = document.getElementById("reply");
            field?.focus({ preventScroll: true });
            field?.scrollIntoView({ block: "center" });
          }}
        >
          Got a reply?
        </a>
      </div>
      {!!list.length && (
        <section className="paper link-preview">
          <details>
            <summary>See what the client gets</summary>
            <h3 id="link-preview-title">What the client link holds</h3>
            <ol>
              {list.map((q) => (
                <li key={q.id}>
                  {q.text}
                  <span className="link-choices">
                    {q.options.map((o) => `${o.id}. ${o.text}`).join(" · ")}
                  </span>
                </li>
              ))}
            </ol>
          </details>
          {!linkFits(list) && (
            <p className="open">
              This list is too long for a link. Use “Copy questions” instead.
            </p>
          )}
        </section>
      )}
      {changed(s) && (
        <p>
          <span>
            Changed since you copied. Replies still match the copied version.
          </span>{" "}
          {!!list.length && "Copy questions again to use this list."}
        </p>
      )}
      {history.length > 0 && (
        <div className="row history-link">
          <button onClick={() => document.getElementById("changes")?.focus()}>
            See changes ({history.length}) ↓
          </button>
          <button onClick={() => navigate("Brief")}>
            View updated brief →
          </button>
        </div>
      )}
      <div className="split correspondence">
        <section className="question-list paper">
          {!list.length && (
            <p>
              {s.questions.length
                ? "All questions are settled."
                : "No questions to copy."}
            </p>
          )}
          {list.map((q, index) => (
            <QuestionRow key={q.id} q={q} index={index} s={s} update={update} />
          ))}
        </section>
        <section className="reply">
          <h2>Client’s reply</h2>
          <p>Check each match before approving it.</p>
          {s.rounds && (
            <label>
              Reply round
              <select
                value={round}
                onChange={(e) => switchRound(Number(e.target.value))}
              >
                {round === 0 && <option value="0">Current questions</option>}
                {s.rounds.map((r, n) => (
                  <option key={n} value={n + 1}>
                    Round {n + 1} ·{" "}
                    {new Date(r.date + "T12:00").toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                    })}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(changed(s) || round < latest) && sent.length > 0 && (
            <details
              className="snapshot"
              onToggle={(e) => setShowSnapshot(e.currentTarget.open)}
            >
              <summary>Questions this reply answers</summary>
              {showSnapshot &&
                sent.map((question, n) => (
                  <p key={question.id}>
                    {questionLines(question, n).join("\n")}
                  </p>
                ))}
            </details>
          )}
          <label>
            Paste their answer
            <textarea
              id="reply"
              rows={3}
              value={text}
              placeholder="1A, 2 by Friday, 3 haan"
              ref={watchEdits}
              onChange={(e) => {
                const value = e.target.value;
                const { type, whole } = edit.current;
                const other = replaced.current;
                setManual({});
                setAdjust(undefined);
                if (whole || (type.startsWith("history") && other))
                  replaced.current = s;
                if (type.startsWith("history") && other?.replyDraft === value) {
                  // Undo brings the old reply back with the round it answered.
                  const { replyDraft, replyRound, draftQuestions } = other;
                  update({ ...s, replyDraft, replyRound, draftQuestions }, "");
                } else
                  update(draftReply(s, value, whole && !picked.current), "");
                picked.current = false;
              }}
            />
          </label>
          <small>
            Use codes like 1A or numbered answers like “2. Friday”. Replies stay
            in this browser.
          </small>
          {asked !== undefined && (
            <p
              role="status"
              className={roundExists(s, asked) ? undefined : "open"}
            >
              {roundExists(s, asked)
                ? asked === round
                  ? `This reply starts with Round ${asked}, so round ${asked} is selected. You can change the round above.`
                  : `This reply says Round ${asked}. You selected round ${round}.`
                : `This reply says Round ${asked}, but this brief has no such round. Nothing is matched.`}
            </p>
          )}
          {text && latest > round && (
            <p>
              {round ? "Reply for round " + round : "Reply from before copying"}
              .{" "}
              <button onClick={() => switchRound(latest)}>
                Match to round {latest}
              </button>
            </p>
          )}
          {matches.map(
            ({ raw, question: matched, reply: answer, unclear, note }, n) => {
              const question = sent.find(
                (q) => q.id === (manual[n] ?? matched?.id),
              );
              const corrected = (q: Question, position: number) =>
                asked !== undefined && answer?.optionId === null
                  ? { ...answer, questionId: q.id }
                  : reassign(raw, q, position);
              const reply =
                question?.id === matched?.id
                  ? answer
                  : question && corrected(question, sent.indexOf(question) + 1);
              if (!reply || !question)
                return (
                  <div key={n}>
                    <p className="open">
                      {note ?? (unclear ? "Not a clear answer" : "Unmatched")} ·{" "}
                      {raw}
                    </p>
                    {!note && sent.some((q) => assign(raw, q)) && (
                      <label>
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
                <article className="match" key={n}>
                  <div className="row">
                    <b className="reply-quote">“{raw}”</b>
                    {!accepted && sent.length > 1 && (
                      <button
                        aria-expanded={adjust === n}
                        onClick={() => setAdjust(adjust === n ? undefined : n)}
                      >
                        Change match
                      </button>
                    )}
                  </div>
                  {!accepted && adjust === n && (
                    <div className="rematch">
                      {sent.map((q, i) => {
                        const next =
                          q.id === matched?.id ? answer : corrected(q, i + 1);
                        return (
                          next && (
                            <button
                              key={q.id}
                              aria-pressed={q === question}
                              onClick={() => {
                                setManual({ ...manual, [n]: q.id });
                                setAdjust(undefined);
                              }}
                            >
                              {i + 1}. {q.text}
                              <small>{next.answer}</small>
                            </button>
                          )
                        );
                      })}
                    </div>
                  )}
                  <b>
                    {sent.indexOf(question) + 1}. {question.text}
                  </b>
                  {((manual[n] && matched?.id !== question.id) ||
                    (accepted && item.evidence?.reassigned)) && (
                    <small>Matched by you</small>
                  )}
                  {item.quotes.length > 0 && !item.value && (
                    <p className="original">
                      Client wrote:{" "}
                      {item.quotes.map((q) => "“" + q.text + "”").join(", ")}
                    </p>
                  )}
                  <p>
                    {reply.optionId && reply.optionId + ". "}
                    {clientAnswer(reply.answer)}
                  </p>
                  {deleted ? (
                    <>
                      <p>This item was deleted.</p>
                      <button
                        onClick={() =>
                          update(restoreItem(s, item.id), "Item restored")
                        }
                      >
                        Restore item
                      </button>
                    </>
                  ) : accepted ? (
                    <strong tabIndex={-1}>Approved</strong>
                  ) : (
                    <>
                      {item.value && (
                        <div>
                          Current · {valueOf(item)}{" "}
                          {item.label === "decision" && "· Decided by you"}
                          {evidenceLines(item).map((line, i) => (
                            <blockquote key={i}>{line}</blockquote>
                          ))}
                        </div>
                      )}
                      <button
                        className="approve"
                        onClick={() => {
                          if (
                            item.evidence &&
                            !window.confirm(
                              "Replace the previous answer with this reply?",
                            )
                          )
                            return;
                          update(
                            approve(
                              s,
                              item,
                              question,
                              reply,
                              round,
                              !!manual[n] && question.id !== matched?.id,
                            ),
                            "Answer approved",
                          );
                          requestAnimationFrame(() => {
                            const next =
                              document.querySelector<HTMLElement>(
                                ".match .approve",
                              ) ?? document.getElementById("changes");
                            next?.focus({ preventScroll: true });
                            (next?.closest(".match") ?? next)?.scrollIntoView({
                              block: "nearest",
                            });
                          });
                        }}
                      >
                        {item.value ? "Use reply" : "Approve answer"}
                      </button>
                      {item.value && (
                        <button
                          onClick={() => {
                            setManual({});
                            setAdjust(undefined);
                            const remaining = matches
                              .filter((_, i) => i !== n)
                              .map((m) => m.raw);
                            if (asked !== undefined && remaining.length) {
                              // Keep the header and line boundaries, including a second round.
                              update(
                                {
                                  ...s,
                                  replyDraft: [
                                    text.trimStart().split(/[\r\n]/)[0],
                                    ...remaining,
                                  ].join("\n"),
                                },
                                "",
                              );
                            } else setText(remaining.join(", "));
                            document.querySelector("textarea")?.focus();
                          }}
                        >
                          Keep current
                        </button>
                      )}
                    </>
                  )}
                </article>
              );
            },
          )}
        </section>
      </div>
      {history.length > 0 && (
        <section className="changes">
          <div className="row">
            <h2 id="changes" tabIndex={-1}>
              What changed
            </h2>
            <div className="actions">
              {rounds.length > 1 && (
                <select
                  aria-label="Filter changes"
                  value={filter ?? ""}
                  onChange={(e) =>
                    setFilter(
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                    )
                  }
                >
                  <option value="">All rounds</option>
                  {rounds.map((n) => (
                    <option key={n} value={n}>
                      {roundName(n)}
                    </option>
                  ))}
                </select>
              )}
              <button
                className="primary"
                onClick={() => copyLog(copyChanges(shown))}
              >
                Copy changes
              </button>
            </div>
          </div>
          <p>Approved replies, newest first.</p>
          {shown.toReversed().map((change, n) => (
            <article key={n}>
              <h3>
                {roundName(change.round)} · {change.question.text}
              </h3>
              <div className="revision">
                <div>
                  <b>Before</b>
                  <p>{previousValue(change)}</p>
                  {earlierEvidence(change).map((line, k) => (
                    <blockquote key={k}>{line}</blockquote>
                  ))}
                </div>
                <div>
                  <b>After</b>
                  <p>{clientAnswer(change.reply.answer)}</p>
                  <blockquote>Reply: “{change.reply.replyQuote}”</blockquote>
                  {change.reassigned && <small>Matched by you</small>}
                </div>
              </div>
            </article>
          ))}
          <button onClick={() => navigate("Brief")}>Check the brief →</button>
        </section>
      )}
    </>
  );
}
