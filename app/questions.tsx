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
import {
  clientAnswer,
  valueOf,
  evidenceLines,
  questionLines,
} from "@/lib/output";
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
export function Questions({ s, update }: Props) {
  const text = s.replyDraft ?? "";
  const setText = (value: string) => update(draftReply(s, value), "");
  const edit = useRef({ type: "", whole: false });
  const replaced = useRef<typeof s>(undefined);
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
  const matches = draftMatches(s);
  const latest = s.rounds?.length ?? 0;
  const switchRound = (replyRound: number) => {
    setManual({});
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
      {changed(s) && (
        <p>
          <span>
            Changed since you copied. Replies still match the copied version.
          </span>{" "}
          {!!list.length && "Copy questions again to use this list."}
        </p>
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
                  // Undo brings the old reply back with the round it answered.
                  const { replyDraft, replyRound, draftQuestions } = other;
                  update({ ...s, replyDraft, replyRound, draftQuestions }, "");
                } else update(draftReply(s, value, whole), "");
              }}
            />
          </label>
          <small>
            Use codes like 1A or a numbered answer like “2. Friday”. Check each
            match before approving.
          </small>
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
            ({ raw, question: matched, reply: answer, unclear }, n) => {
              const question = matched ?? sent.find((q) => q.id === manual[n]);
              const reply =
                answer ??
                (question && assign(raw, question, sent.indexOf(question) + 1));
              if (!reply || !question)
                return (
                  <div key={n}>
                    <p className="open">
                      {unclear ? "Not a clear answer" : "Unmatched"} · {raw}
                    </p>
                    {sent.some((q) => assign(raw, q)) && (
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
                <article key={n}>
                  <b>
                    {raw} · {question.text}
                  </b>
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
                    <strong
                      tabIndex={-1}
                      ref={(node) => {
                        if (node && document.activeElement === document.body)
                          node.focus();
                      }}
                    >
                      Approved
                    </strong>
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
                    </>
                  )}
                </article>
              );
            },
          )}
        </section>
      </div>
      {history.length > 0 && (
        <section>
          <h2>What changed</h2>
          {history.map(({ question, reply, previous, round }, n) => (
            <article key={n}>
              <b>
                {round ? "Round " + round : "Before copying"} · {question.text}
              </b>
              <p>
                {previous} → {clientAnswer(reply.answer)}
              </p>
              <p>Reply: “{reply.replyQuote}”</p>
            </article>
          ))}
        </section>
      )}
    </>
  );
}
