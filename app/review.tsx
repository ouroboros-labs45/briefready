import { useState, useMemo, useCallback, type ComponentProps } from "react";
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
            ?.querySelector<HTMLElement>(
              ".topic, .entry-tools button:last-child",
            )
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
          if (suggestion) return;
          requestAnimationFrame(
            () =>
              document
                .getElementById("entry-" + item.id)
                ?.querySelector<HTMLButtonElement>(
                  ".entry-tools button:last-child",
                )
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
  compare,
}: Props & {
  item: Item;
  review: boolean;
  selected: boolean;
  select: () => void;
  compare?: () => void;
}) {
  const [editing, setEditing] = useState(false);

  const effective = status(s, item);

  return (
    <article className={selected ? "selected" : ""} id={"entry-" + item.id}>
      <div className="row entry-title">
        <div className="entry-name">
          {review && item.quotes.length ? (
            <button aria-pressed={selected} onClick={select} className="topic">
              {item.topic}
            </button>
          ) : (
            <strong>{item.topic}</strong>
          )}
          <span
            className={
              "stamp " +
              effective.label +
              (effective.pending ? " pending-confirmation" : "")
            }
          >
            {effective.pending
              ? effective.check
                ? "Check quote"
                : "Needs your OK"
              : itemLabel(item)}
          </span>
        </div>
        <div className="entry-tools">
          {review && !editing && (
            <button
              className="delete"
              onClick={() => {
                const editor = document.querySelector<HTMLInputElement>(
                  ".readings form input",
                );
                if (editor) return editor.focus();
                update(remove(s, item.id), "Item deleted");
              }}
            >
              Delete
            </button>
          )}
          <button
            onClick={() => setEditing(true)}
            disabled={editing}
            aria-expanded={editing}
          >
            Edit
          </button>
        </div>
      </div>
      {item.manual && <b>Added by you</b>}
      {s.review.source === "fallback" && item.label === "missing" && (
        <small>Check manually</small>
      )}
      {(item.topic !== item.value || item.evidence) &&
        (!review || item.value || openConflict(item)) && <p>{valueOf(item)}</p>}
      {effective.check && <b className="open">Check this quote</b>}
      {item.wording && (
        <p className="open">
          You changed this wording. Check it still matches the quote.
        </p>
      )}
      <div className="proof">
        <div>
          {evidenceLines(item).map((line, n) => (
            <blockquote key={n}>
              {!item.evidence && <b>[{item.quotes[n].spanId}] </b>}
              {line}
            </blockquote>
          ))}
        </div>
        {!editing && effective.pending && (
          <button
            className="approve"
            onClick={(e) => {
              e.currentTarget
                .closest("article")
                ?.querySelector<HTMLElement>(
                  ".topic, .entry-tools button:last-child",
                )
                ?.focus();
              update(save(s, { ...item, approved: true }), "Approved");
            }}
          >
            Approve
          </button>
        )}
        {!editing && compare && (
          <button className="compare" onClick={compare}>
            Compare readings
          </button>
        )}
      </div>
      {editing && (
        <Editor
          s={s}
          update={update}
          item={item}
          close={() => setEditing(false)}
        />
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
    <section className={"brief paper " + (checklist ? "checklist" : "")}>
      {groups(s, checklist).map((g) => (
        <div key={g.title}>
          <h2>{g.title}</h2>
          {!g.items.length && <p>Nothing yet</p>}
          {g.items.map((item) =>
            checklist ? (
              <p className="check" key={item.id}>
                <span aria-hidden="true">□</span>
                <span>
                  <strong>{item.topic}</strong>
                  {(item.topic !== item.value || item.evidence) && (
                    <> · {valueOf(item)}</>
                  )}{" "}
                  <span
                    className={
                      "stamp " +
                      item.label +
                      (status(s, item).pending ? " pending-confirmation" : "")
                    }
                  >
                    {status(s, item).pending
                      ? "Needs your OK"
                      : itemLabel(item)}
                  </span>
                  {item.manual && " · Added by you"}
                  {item.evidence ? (
                    evidenceLines(item).map((line) => (
                      <small key={line}>{line}</small>
                    ))
                  ) : (
                    <small>
                      {origin(item, s.review.source === "fallback")}
                      {item.label === "confirmed" &&
                        " " +
                          item.quotes.map((q) => "“" + q.text + "”").join(", ")}
                    </small>
                  )}
                </span>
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
function Comparison({
  s,
  update,
  options,
  current,
  choose,
}: Props & {
  options: Item[];
  current: Item;
  choose: (id: string) => void;
}) {
  const [choice, setChoice] = useState<{ id: string; value: string }>();
  const suggestion = choice?.id === current.id ? choice.value : undefined;
  const readings = s.review.items.find((i) => i.id === current.id)!.readings!;
  return (
    <section className="readings" aria-labelledby="comparison-title">
      <div className="row">
        <h2 id="comparison-title" tabIndex={-1}>
          Floor vs Ceiling
        </h2>
        <small>{suggestionLabel(s.review.source)} only</small>
      </div>
      <select
        aria-label="Compare an open point"
        value={current.id}
        disabled={!!suggestion}
        onChange={(e) => choose(e.target.value)}
      >
        {options.map((i) => (
          <option key={i.id} value={i.id}>
            {i.topic} · {itemLabel(i)}
            {i.quotes[0] && " [" + i.quotes[0].spanId + "]"}
          </option>
        ))}
      </select>
      {suggestion ? (
        <Editor
          item={current}
          suggestion={suggestion}
          s={s}
          update={update}
          close={() => {
            setChoice(undefined);
            document.getElementById("comparison-title")?.focus();
          }}
        />
      ) : (
        <div className="pair">
          {(["floor", "ceiling"] as const).map((key) => {
            const name = key === "floor" ? "Lean" : "Ambitious";
            return (
              <section key={key}>
                <b>{name}</b>
                <p>{readings[key]}</p>
                <button
                  onClick={() =>
                    setChoice({ id: current.id, value: readings[key] })
                  }
                >
                  Use {name}
                </button>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
export function ReviewScreen({ s, update }: Props) {
  const [selected, setSelected] = useState("");
  const [adding, setAdding] = useState(false);
  const message = useMemo(() => lines(s), [s]);
  const list = items(s);
  const [comparison, setComparison] = useState("");
  const ranked = s.questions.map((q) => q.itemId);
  const priority = (item: Item) =>
    ranked.includes(item.id) ? ranked.indexOf(item.id) : ranked.length;
  const options = list
    .filter(
      (i) => !i.value && s.review.items.find((r) => r.id === i.id)?.readings,
    )
    .sort((a, b) => priority(a) - priority(b));
  const current = options.find((i) => i.id === comparison) ?? options[0];
  const warning = list.find(openConflict);
  const pending = unchecked(s);
  const [scroll, setScroll] = useState(false);
  const observeMessage = useCallback((node: HTMLDetailsElement | null) => {
    if (!node) return;
    const measure = () =>
      setScroll(
        node.open && node.scrollHeight > node.scrollTop + node.clientHeight + 2,
      );
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    for (const child of node.children) observer.observe(child);
    node.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      node.removeEventListener("scroll", measure);
    };
  }, []);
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
        const evidence = document.querySelector<HTMLElement>(
          ".message mark.active [role=button]",
        );
        evidence?.focus({ preventScroll: true });
        evidence?.scrollIntoView({ block: "nearest" });
      });
  }
  return (
    <>
      <div className="review-guide">
        <p>
          {pending.length
            ? "Only approved claims count as facts."
            : "Open points stay out of the agreed work."}
        </p>
        <div className="counts">
          {(["confirmed", "unclear", "missing"] as const).map((label) => {
            const count = list.filter(
              (item) => status(s, item).label === label,
            ).length;
            return (
              <button
                key={label}
                disabled={!count}
                onClick={() =>
                  document
                    .getElementById(
                      label === "confirmed" && pending.length
                        ? "pending-review"
                        : "group-" + label,
                    )
                    ?.focus()
                }
              >
                {label === "confirmed" && pending.length ? (
                  <>
                    {count - pending.length} of <span>{count} confirmed</span>
                  </>
                ) : (
                  <span>
                    {count} {label}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className="split workspace">
        <aside>
          <details open className="message paper" ref={observeMessage}>
            <summary>
              Client message{" "}
              {scroll && <span className="scroll-cue">Scroll for more</span>}
            </summary>
            <small>
              Choose a number to add a sentence. Dashed words may be vague.
            </small>
            {message
              .filter((line) => line.parts.length)
              .map(({ span, parts }, n) => (
                <div
                  key={n}
                  className={
                    span?.speaker === "builder"
                      ? "sentence builder"
                      : "sentence"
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
                    if (!part.ids.length)
                      return <span key={k}>{part.text}</span>;
                    return (
                      <mark
                        key={k}
                        className={
                          (part.vague >= 0
                            ? "dashed"
                            : part.solid
                              ? "solid"
                              : "candidate") +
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
                                  Math.min(
                                    bounds.left,
                                    window.innerWidth - 155,
                                  ),
                                ),
                                top: Math.min(
                                  bounds.bottom,
                                  window.innerHeight - 70,
                                ),
                              });
                              setWord(part.vague);
                              const popup =
                                document.getElementById("word-menu");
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
          {current && (
            <Comparison
              s={s}
              update={update}
              options={options}
              current={current}
              choose={setComparison}
            />
          )}
        </aside>
        <section className="decisions">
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
          {pending.some((i) => status(s, i).check) && (
            <p className="open">
              Some claims lack a clear support check. Review each one
              separately.
            </p>
          )}
          {pending.length > 0 && (
            <div className="row pending" id="pending-review" tabIndex={-1}>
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
                    {label === "confirmed" && pending.length
                      ? "Check against the message"
                      : labels[label]}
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
                      compare={
                        options.includes(item)
                          ? () => {
                              const panel =
                                document.querySelector(".readings form");
                              if (panel) {
                                panel.querySelector("input")?.focus();
                                return;
                              }
                              setComparison(item.id);
                              requestAnimationFrame(() => {
                                const heading =
                                  document.getElementById("comparison-title");
                                heading?.focus({ preventScroll: true });
                                heading?.scrollIntoView({ block: "nearest" });
                              });
                            }
                          : undefined
                      }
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
