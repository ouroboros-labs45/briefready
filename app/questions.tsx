import { useState } from "react";
import {
  assign,
  approve,
  editQuestion,
  items,
  match,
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
    <article id={"question-" + q.id}>
      {editing ? (
        <form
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
              <input required name={o.id} defaultValue={o.text} />
            </label>
          ))}
          <button className="primary">Save question</button>{" "}
          <button type="button" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <>
          <h3>
            {index + 1}. {q.text}
          </h3>
          {q.options.map((o) => (
            <p key={o.id}>
              {o.id}. {o.text}
            </p>
          ))}
          <small>Why this matters · {q.why}</small>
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
  const [text, setText] = useState("");
  const list = questions(s);
  const [manual, setManual] = useState<Record<number, string>>({});
  const matches = match(text, list);
  function changeQuestions(next: Props["s"], message: string) {
    if (text.trim()) {
      setText("");
      setManual({});
      update(
        next,
        message + ". Paste the reply again to check the new questions.",
      );
    } else update(next, message);
  }
  return (
    <div className="split">
      <section className="question-list">
        {list.map((q, index) => (
          <QuestionRow
            key={q.id}
            q={q}
            index={index}
            s={s}
            update={changeQuestions}
          />
        ))}
      </section>
      <section className="reply">
        <h2>Client’s reply</h2>
        <label>
          Paste their answer
          <textarea
            rows={4}
            value={text}
            placeholder="1A, 2B, 3A"
            onChange={(e) => {
              setText(e.target.value);
              setManual({});
            }}
          />
        </label>
        {matches.map(({ raw, question: matched, reply: answer }, n) => {
          const question = matched ?? list.find((q) => q.id === manual[n]);
          const reply = answer ?? (question && assign(raw, question));
          if (!reply || !question)
            return (
              <div key={n} className="open">
                Unmatched · {raw}
                {!/^\d/.test(raw) && list.some((q) => assign(raw, q)) && (
                  <label>
                    Choose a question
                    <select
                      value={manual[n] ?? ""}
                      onChange={(e) =>
                        setManual({ ...manual, [n]: e.target.value })
                      }
                    >
                      <option value="">Choose…</option>
                      {list.map(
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
          const item = items(s).find((i) => i.id === question.itemId)!;
          const accepted =
            item.evidence?.question.id === question.id &&
            item.evidence.reply.replyQuote === raw &&
            item.evidence.reply.answer === reply.answer;
          return (
            <article key={n}>
              <b>
                {raw} · {question.text}
              </b>
              <p>
                {reply.optionId && reply.optionId + ". "}
                {clientAnswer(reply.answer)}
              </p>
              {accepted ? (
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
                    onClick={() =>
                      update(
                        approve(s, item, question, reply),
                        "Answer approved",
                      )
                    }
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
        })}
      </section>
    </div>
  );
}
