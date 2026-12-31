import { useState, useMemo } from "react";
import { Section } from "@/lib/contract";
import {
  items,
  change,
  save,
  dismiss,
  remove,
  type State,
  type Item,
} from "@/lib/state";
import { labels, headings, evidenceLines, valueOf, groups } from "@/lib/output";
import { lines } from "@/lib/marks";

export type Props = { s: State; update: (s: State, message: string) => void };
function Editor({
  s,
  update,
  item,
  close,
}: Props & { item: Item; close: () => void }) {
  const [label, setLabel] = useState(item.label);
  const [error, setError] = useState("");
  const needsQuote = label === "confirmed" || label === "unclear";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const next = change(
          s,
          { ...item, section: Section.parse(data.get("section")) },
          label,
          String(data.get("topic")),
          String(data.get("value") ?? ""),
          String(data.get("quote") ?? ""),
        );
        if (!next) {
          setError(
            "Enter a topic and, for a client claim, an exact quote from one client sentence. Use Decided by you for your own value.",
          );
          return;
        }
        update(next, "Item saved");
        close();
        requestAnimationFrame(() =>
          document
            .getElementById("entry-" + item.id)
            ?.querySelector("button")
            ?.focus(),
        );
      }}
    >
      <label>
        Topic
        <input name="topic" defaultValue={item.topic} required autoFocus />
      </label>
      <label>
        Section
        <select name="section" defaultValue={item.section}>
          {Section.options.map((k) => (
            <option key={k} value={k}>
              {headings[k]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Label
        <select
          aria-label="Label"
          value={label}
          onChange={(e) => setLabel(e.target.value as Item["label"])}
        >
          {Object.entries(labels).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {(label === "confirmed" || label === "decision") && (
        <label>
          Wording
          <input name="value" defaultValue={item.value} required />
        </label>
      )}
      {needsQuote && (
        <label>
          Exact client quote
          <textarea
            name="quote"
            rows={2}
            placeholder={
              item.quotes.length
                ? "Leave blank to keep the quotes above"
                : "Paste words from the message"
            }
            required={
              !item.evidence &&
              (!item.quotes.length ||
                (label === "confirmed" && item.label !== "confirmed"))
            }
          />
        </label>
      )}
      <p role="alert">{error}</p>
      <button className="primary">Save item</button>{" "}
      <button type="button" onClick={close}>
        Cancel
      </button>
    </form>
  );
}
function Entry({
  s,
  update,
  item,
  review,
  selected,
  select,
}: Props & {
  item: Item;
  review: boolean;
  selected: boolean;
  select: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const source = s.review.items.find((i) => i.id === item.id);
  return (
    <article className={selected ? "selected" : ""} id={"entry-" + item.id}>
      <div className="row">
        {review ? (
          <button aria-pressed={selected} onClick={select} className="topic">
            {item.topic}
          </button>
        ) : (
          <strong>{item.topic}</strong>
        )}
        <button onClick={() => setEditing(!editing)} aria-expanded={editing}>
          Edit
        </button>
      </div>
      <p>
        {valueOf(item)} {item.label === "decision" && <b> · Decided by you</b>}
      </p>
      {item.label === "confirmed" &&
        source?.support === "weak" &&
        !item.evidence && <b className="open">Check this quote</b>}
      {(review || item.label === "confirmed") &&
        evidenceLines(item).map((line, n) => (
          <blockquote key={n}>{line}</blockquote>
        ))}
      {editing ? (
        <Editor
          s={s}
          update={update}
          item={item}
          close={() => setEditing(false)}
        />
      ) : (
        review && (
          <>
            {item.label === "confirmed" &&
              (item.approved ? (
                <b>Approved</b>
              ) : (
                <button
                  onClick={(e) => {
                    e.currentTarget
                      .closest("article")
                      ?.querySelector("button")
                      ?.focus();
                    update(save(s, { ...item, approved: true }), "Approved");
                  }}
                >
                  Approve
                </button>
              ))}
            <button onClick={() => update(remove(s, item.id), "Item deleted")}>
              Delete
            </button>
            {source?.readings && !item.value && (
              <details>
                <summary>AI suggestions</summary>
                <p>
                  <b>Lean reading</b> {source.readings.floor}
                </p>
                <p>
                  <b>Ambitious reading</b> {source.readings.ceiling}
                </p>
              </details>
            )}
          </>
        )
      )}
    </article>
  );
}
export function Brief({
  s,
  update,
  checklist,
}: Props & { checklist: boolean }) {
  return (
    <section>
      {groups(s, checklist).map((g) => (
        <div key={g.title}>
          <h2>{g.title}</h2>
          {g.items.map((item) =>
            checklist ? (
              <p className="check" key={item.id}>
                □ {item.topic} — {valueOf(item)}{" "}
                {item.label === "decision" && "· Decided by you"}
              </p>
            ) : (
              <Entry
                key={item.id}
                s={s}
                update={update}
                item={item}
                review={false}
                selected={false}
                select={() => {}}
              />
            ),
          )}
        </div>
      ))}
    </section>
  );
}
export function ReviewScreen({ s, update }: Props) {
  const [selected, setSelected] = useState("");
  const [adding, setAdding] = useState(false);
  const message = useMemo(() => lines(s), [s]);
  const list = items(s);
  function select(id: string, fromText: boolean) {
    setSelected(id);
    if (fromText)
      document
        .getElementById("entry-" + id)
        ?.querySelector("button")
        ?.focus();
    else
      requestAnimationFrame(() => {
        const panel = document.querySelector<HTMLDetailsElement>(".message");
        if (panel) panel.open = true;
        document
          .querySelector<HTMLElement>(".message mark.active")
          ?.scrollIntoView({ block: "nearest" });
      });
  }
  return (
    <div className="split">
      <details open className="message">
        <summary>Client message</summary>
        {message.map(({ span, parts }, n) => (
          <div key={n} className="sentence">
            {span && (
              <b>
                {span.id} {span.speaker === "builder" && "· Builder"}
              </b>
            )}
            {parts.map((part, k) => {
              const id = part.ids.find((id) => list.some((i) => i.id === id));
              if (!part.ids.length) return <span key={k}>{part.text}</span>;
              return (
                <mark
                  key={k}
                  className={
                    (part.solid ? "solid" : "dashed") +
                    (part.ids.includes(selected) && selected ? " active" : "")
                  }
                >
                  {id ? (
                    <button onClick={() => select(id, true)}>
                      {part.text}
                    </button>
                  ) : (
                    part.text
                  )}
                </mark>
              );
            })}
          </div>
        ))}
        <div className="words">
          {s.review.vague.map(({ quote }, n) =>
            s.dismissed.includes(n) ? null : (
              <button
                key={n}
                onClick={() => {
                  document
                    .querySelector<HTMLElement>(".message summary")
                    ?.focus();
                  update(dismiss(s, n), "Word dismissed");
                }}
              >
                Dismiss “{quote.text}”
              </button>
            ),
          )}
        </div>
      </details>
      <section>
        {(["confirmed", "unclear", "missing", "decision"] as const).map(
          (label) => {
            const group = list.filter((i) => i.label === label);
            return group.length ? (
              <div key={label}>
                <h2
                  className={
                    label === "unclear" || label === "missing" ? "open" : ""
                  }
                >
                  {labels[label]} · {group.length}
                </h2>
                {group.map((item) => (
                  <Entry
                    key={item.id}
                    item={item}
                    s={s}
                    update={update}
                    review
                    selected={selected === item.id}
                    select={() => select(item.id, false)}
                  />
                ))}
              </div>
            ) : null;
          },
        )}
        {adding ? (
          <Editor
            s={s}
            update={update}
            item={{
              id: crypto.randomUUID(),
              label: "missing",
              topic: "",
              value: "",
              section: "project",
              approved: false,
              quotes: [],
            }}
            close={() => setAdding(false)}
          />
        ) : (
          <button onClick={() => setAdding(true)}>Add item</button>
        )}
      </section>
    </div>
  );
}
