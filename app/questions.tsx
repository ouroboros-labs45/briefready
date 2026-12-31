import { useState } from "react";
import { approve, editQuestion, items, match, questions } from "@/lib/state";
import { valueOf } from "@/lib/output";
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
  const matches = match(text, list);
  function changeQuestions(next: Props["s"], message: string) {
    if (text.trim()) {
      setText("");
      update(
        next,
        message + ". Paste the reply again to check the new questions.",
      );
    } else update(next, message);
  }
  return (
    <div className="split">
      <section>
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
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {matches.map(({ raw, question, reply }, n) => {
          if (!reply || !question)
            return (
              <p key={n} className="open">
                Unmatched · {raw}
              </p>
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
                {reply.optionId}. {reply.answer}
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
                    <p>
                      Current · {valueOf(item)}{" "}
                      {item.label === "decision" && "· Decided by you"}
                    </p>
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
                      onClick={() =>
                        setText(
                          matches
                            .filter((_, i) => i !== n)
                            .map((m) => m.raw)
                            .join(", "),
                        )
                      }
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
