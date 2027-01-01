import { useState, useMemo, type ComponentProps } from "react";
import { Section } from "@/lib/contract";
import {
  items,
  approveAll,
  unchecked,
  status,
  addSentence,
  change,
  save,
  dismiss,
  remove,
  type State,
  type Item,
} from "@/lib/state";
import {
  labels,
  itemLabel,
  openConflict,
  headings,
  evidenceLines,
  valueOf,
  groups,
  suggestionLabel,
  source as origin,
} from "@/lib/output";
import { lines } from "@/lib/marks";

function Word(props: ComponentProps<"span">) {
  return (
    <span
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.currentTarget.click();
        }
      }}
      {...props}
    />
  );
}
export type Props = { s: State; update: (s: State, message: string) => void };
function Editor({
  s,
  update,
  item,
  close,
  suggestion,
}: Props & { item: Item; close: () => void; suggestion?: string }) {
  const [label, setLabel] = useState<Item["label"]>(
    suggestion ? "decision" : item.label,
  );
  const [error, setError] = useState("");
  const needsQuote = label === "confirmed" || label === "unclear";
  return (
    <form
      onChange={(e) => {
        e.currentTarget.dataset.dirty = "true";
      }}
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
          <input
            name="value"
            defaultValue={suggestion ?? item.value}
            required
          />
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
      <button
        type="button"
        onClick={() => {
          close();
          requestAnimationFrame(
            () =>
              document
                .getElementById("entry-" + item.id)
                ?.querySelector<HTMLButtonElement>(".row button:last-child")
                ?.focus() ?? undefined,
          );
        }}
      >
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
  const [suggestion, setSuggestion] = useState<string>();
  const effective = status(s, item);
  const source = s.review.items.find((i) => i.id === item.id);
  return (
    <article className={selected ? "selected" : ""} id={"entry-" + item.id}>
      <div className="row entry-title">
        {review ? (
          <button aria-pressed={selected} onClick={select} className="topic">
            {item.topic}
          </button>
        ) : (
          <strong>{item.topic}</strong>
        )}
        <button
          onClick={() => {
            setSuggestion(undefined);
            setEditing(!editing);
          }}
          aria-expanded={editing}
        >
          Edit
        </button>
      </div>
      <div className="stamps">
        <span
          className={
            "stamp " +
            effective.label +
            (effective.pending ? " pending-confirmation" : "")
          }
        >
          {itemLabel(item)}
          {effective.pending ? " · needs your OK" : ""}
        </span>
        {item.manual && <b>Added by you</b>}
        {s.review.source === "fallback" && item.label === "missing" && (
          <small>Check manually</small>
        )}
      </div>
      {(item.topic !== item.value || item.evidence) && <p>{valueOf(item)}</p>}
      {effective.check && <b className="open">Check this quote</b>}
      {item.wording && (
        <p className="open">
          Your wording ·{" "}
          <span>
            You changed this wording. Check it still matches the quote.
          </span>
        </p>
      )}
      {(review || item.label === "confirmed" || item.label === "unclear") &&
        evidenceLines(item).map((line, n) => (
          <blockquote key={n}>{line}</blockquote>
        ))}
      {editing ? (
        <Editor
          s={s}
          update={update}
          item={item}
          suggestion={suggestion}
          close={() => {
            setEditing(false);
            setSuggestion(undefined);
          }}
        />
      ) : (
        (review || item.label === "confirmed") && (
          <>
            {effective.pending && (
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
            )}
            {review && (
              <button
                className="delete"
                onClick={() => update(remove(s, item.id), "Item deleted")}
              >
                Delete
              </button>
            )}
            {source?.readings && !item.value && (
              <div className="readings">
                <small>
                  {suggestionLabel(s.review.source)}. These are ideas.
                </small>
                <div>
                  {(["floor", "ceiling"] as const).map((key) => (
                    <section key={key}>
                      <b>{key === "floor" ? "Lean" : "Ambitious"}</b>
                      <p>{source.readings![key]}</p>
                      <button
                        onClick={() => {
                          setSuggestion(source.readings![key]);
                          setEditing(true);
                        }}
                      >
                        Use {key === "floor" ? "Lean" : "Ambitious"}
                      </button>
                    </section>
                  ))}
                </div>
              </div>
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
    <section className="brief">
      {groups(s, checklist).map((g) => (
        <div key={g.title}>
          <h2>{g.title}</h2>
          {!g.items.length && <p>Nothing yet</p>}
          {g.items.map((item) =>
            checklist ? (
              <p className="check" key={item.id}>
                <span aria-hidden="true">□</span> {item.topic}
                {(item.topic !== item.value || item.evidence) &&
                  ": " + valueOf(item)}
                {[
                  origin(item, s.review.source === "fallback"),
                  (item.label === "unclear" || item.label === "missing") &&
                    itemLabel(item),
                  status(s, item).pending && "Confirmed · needs your OK",
                  item.manual && "Added by you",
                  item.label === "decision" && "Decided by you",
                ]
                  .filter(Boolean)
                  .map((part) => " · " + part)}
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
  const warning = list.find(openConflict);
  const pending = unchecked(s);
  const [scroll, setScroll] = useState(false);
  const [sentence, setSentence] = useState("");
  const [word, setWord] = useState<number>();
  const [position, setPosition] = useState({ left: 0, top: 0 });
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
    <>
      <div className="counts">
        {(["confirmed", "unclear", "missing"] as const).map((label) => {
          const count = list.filter(
            (item) => status(s, item).label === label,
          ).length;
          return (
            <button
              key={label}
              disabled={!count}
              onClick={() => document.getElementById("group-" + label)?.focus()}
            >
              {count} {label}
            </button>
          );
        })}
      </div>
      <div className="split">
        <details
          open
          className="message"
          ref={(node) => {
            if (node) setScroll(node.scrollHeight > node.clientHeight + 2);
          }}
          onScroll={(e) => {
            const node = e.currentTarget;
            setScroll(
              node.scrollHeight > node.scrollTop + node.clientHeight + 2,
            );
          }}
        >
          <summary>
            Client message{" "}
            {scroll && <span className="scroll-cue">Scroll for more</span>}
          </summary>
          <small>Choose a client sentence number to add its exact words.</small>
          {message
            .filter((line) => line.parts.length)
            .map(({ span, parts }, n) => (
              <div
                key={n}
                className={
                  span?.speaker === "builder" ? "sentence builder" : "sentence"
                }
              >
                {span && (
                  <b>
                    {span.speaker === "client" ? (
                      <button
                        aria-pressed={sentence === span.id}
                        onClick={() =>
                          setSentence(sentence === span.id ? "" : span.id)
                        }
                      >
                        {span.id}
                      </button>
                    ) : (
                      <>
                        {span.id}
                        <span>Builder</span>
                      </>
                    )}
                  </b>
                )}
                {parts.map((part, k) => {
                  const id = part.ids.find((id) =>
                    list.some((i) => i.id === id),
                  );
                  if (!part.ids.length) return <span key={k}>{part.text}</span>;
                  return (
                    <mark
                      key={k}
                      className={
                        (part.solid && part.vague < 0 ? "solid" : "dashed") +
                        (part.ids.includes(selected) && selected
                          ? " active"
                          : "")
                      }
                    >
                      {part.vague >= 0 ? (
                        <Word
                          aria-expanded={word === part.vague}
                          onClick={(e) => {
                            if (id) setSelected(id);
                            const bounds =
                              e.currentTarget.getBoundingClientRect();
                            setPosition({
                              left: Math.max(
                                8,
                                Math.min(bounds.left, window.innerWidth - 155),
                              ),
                              top: Math.min(
                                bounds.bottom,
                                window.innerHeight - 70,
                              ),
                            });
                            setWord(part.vague);
                            const popup = document.getElementById("word-menu");
                            popup?.showPopover();
                            popup?.querySelector("button")?.focus();
                          }}
                        >
                          {part.text}
                        </Word>
                      ) : id ? (
                        <Word onClick={() => select(id, true)}>
                          {part.text}
                        </Word>
                      ) : (
                        part.text
                      )}
                    </mark>
                  );
                })}
                {span && sentence === span.id && (
                  <div className="sentence-action">
                    <button
                      onClick={() => {
                        const next = addSentence(
                          s,
                          span.id,
                          crypto.randomUUID(),
                        );
                        if (next) update(next, "Sentence added");
                        setSentence("");
                      }}
                      disabled={list.some(
                        (i) => i.manual && i.quotes[0].spanId === span.id,
                      )}
                    >
                      Add as confirmed
                    </button>
                  </div>
                )}
              </div>
            ))}

          <div
            popover="auto"
            id="word-menu"
            style={position}
            onToggle={(e) => {
              if (e.newState === "closed") setWord(undefined);
            }}
          >
            <button
              onClick={() => {
                if (word === undefined) return;
                document.getElementById("word-menu")?.hidePopover();
                update(dismiss(s, word), "Word dismissed");
                document
                  .querySelector<HTMLElement>(".message summary")
                  ?.focus();
              }}
            >
              Not vague
            </button>
          </div>
        </details>
        <section>
          {warning && (
            <section className="conflict" aria-labelledby="conflict-title">
              <h2 id="conflict-title">These may clash</h2>
              {evidenceLines(warning).map((line, n) => (
                <blockquote key={n}>{line}</blockquote>
              ))}
              <p>
                Agree what comes first. This is our warning, not something the
                client said.
              </p>
            </section>
          )}
          {pending.length > 0 && (
            <div className="row pending">
              <b>Needs your OK · {pending.length}</b>
              <button
                disabled={pending.every((i) => !status(s, i).bulk)}
                onClick={() => {
                  update(approveAll(s), "Checked items approved");
                  document.querySelector<HTMLElement>(".topic")?.focus();
                }}
              >
                Approve all
              </button>
            </div>
          )}
          {(["confirmed", "unclear", "missing", "decision"] as const).map(
            (label) => {
              const group = list.filter((i) => status(s, i).label === label);
              return group.length ? (
                <div key={label}>
                  <h2
                    id={"group-" + label}
                    tabIndex={-1}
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
              close={() => {
                setAdding(false);
                requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLButtonElement>(".add-item")
                    ?.focus(),
                );
              }}
            />
          ) : (
            <button className="add-item" onClick={() => setAdding(true)}>
              Add item
            </button>
          )}
        </section>
      </div>
    </>
  );
}
