import { useState, useMemo, useCallback, type ComponentProps } from "react";
import { Section } from "@/lib/contract";
import {
  items,
  questions,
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
  beforeQuote,
  labels,
  itemLabel,
  unclearReason,
  openConflict,
  headings,
  evidenceLines,
  valueOf,
  groups,
  suggestionLabel,
  source as origin,
} from "@/lib/output";
import { lines } from "@/lib/marks";
import { LaterRequest } from "./later";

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
  canDelete,
}: Props & {
  item: Item;
  close: () => void;
  suggestion?: string;
  canDelete?: boolean;
}) {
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
      {canDelete && (
        <button
          type="button"
          className="delete"
          onClick={() => {
            if (document.querySelector(".readings form")) {
              document
                .querySelector<HTMLInputElement>(".readings form input")
                ?.focus();
              return;
            }
            update(remove(s, item.id), "Item deleted");
          }}
        >
          Delete
        </button>
      )}
    </form>
  );
}
function PendingLabel({ check = false }: { check?: boolean }) {
  return (
    <>
      <span className="screen-only">{check ? "Check quote" : "Needs your OK"}</span>
      <span className="print-only">Not approved yet</span>
    </>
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
  afterApproval,
  again,
}: Props & {
  item: Item;
  again?: boolean;
  review: boolean;
  selected: boolean;
  select: () => void;
  compare?: () => void;
  afterApproval?: () => void;
}) {
  const [editing, setEditing] = useState(false);

  const effective = status(s, item);
  const reason = unclearReason(item);

  return (
    <article className={selected ? "selected" : ""} id={"entry-" + item.id}>
      <div className="row entry-title">
        <div className="entry-name">
          {review && item.quotes.length ? (
            <button
              aria-pressed={selected}
              title="Show in client message"
              onClick={select}
              className="topic"
            >
              {item.topic}
            </button>
          ) : compare ? (
            <button
              className="topic gap-link"
              aria-label={"Compare readings for " + item.topic}
              onClick={compare}
            >
              {item.topic}
            </button>
          ) : (
            <strong className={again ? "again" : undefined}>
              {item.topic}
            </strong>
          )}
          <span
            className={
              "stamp " +
              effective.label +
              (effective.pending ? " pending-confirmation" : "")
            }
          >
            {effective.pending ? <PendingLabel check={effective.check} /> : itemLabel(item)}
          </span>
        </div>
        <div className="entry-tools">
          {review && openConflict(item) && !editing && (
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
            onClick={() => {
              const other = document.querySelector<HTMLInputElement>(
                ".readings form input",
              );
              if (other) return other.focus();
              setEditing(true);
            }}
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
        (!review || item.value || openConflict(item)) && (
          <p className={item.value ? "value" : "value open"}>{valueOf(item)}</p>
        )}
      {effective.check && <b className="open screen-only">Check this quote</b>}
      {item.wording && (
        <p className="open screen-only">
          You changed this wording. Check it still matches the quote.
        </p>
      )}
      <div className="proof">
        <div>
          {reason && <p className="unclear-reason">{reason}</p>}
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
              if (!afterApproval)
                e.currentTarget
                  .closest("article")
                  ?.querySelector<HTMLElement>(
                    ".topic, .entry-tools button:last-child",
                  )
                  ?.focus();
              update(save(s, { ...item, approved: true }), "Approved");
              afterApproval?.();
            }}
          >
            Approve
          </button>
        )}
        {!editing && compare && item.quotes.length > 0 && (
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
          canDelete={review && !openConflict(item)}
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
  navigate,
}: Props & { checklist: boolean; navigate: (tab: string) => void }) {
  const open = questions(s).length;
  const topics = checklist ? [] : beforeQuote(s);
  return (
    <section className={"brief paper " + (checklist ? "checklist" : "")}>
      {topics.length > 0 && (
        <p className="before-quote">
          <strong>Settle before quoting</strong> · {topics.join(" · ")}
        </p>
      )}
      {!checklist && items(s).some((i) => status(s, i).approved) && (
        <LaterRequest s={s} />
      )}
      {groups(s, checklist).map((g) => (
        <div key={g.title}>
          <h2>{g.title}</h2>
          <div>
            {!g.items.length && <p className="empty">Nothing yet</p>}
            {g.items.map((item, n) =>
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
                      {status(s, item).pending ? <PendingLabel /> : itemLabel(item)}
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
                            item.quotes
                              .map((q) => "“" + q.text + "”")
                              .join(", ")}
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
                  again={g.items[n - 1]?.topic === item.topic}
                  selected={false}
                  select={() => {}}
                />
              ),
            )}
          </div>
        </div>
      ))}
      {!checklist && open > 0 && (
        <div className="row next-step">
          <b>
            {open === 1
              ? "1 question is ready for the client."
              : open + " questions are ready for the client."}
          </b>
          <button className="primary" onClick={() => navigate("Questions")}>
            See questions
          </button>
        </div>
      )}
    </section>
  );
}
function Comparison({
  s,
  update,
  options,
  active,
}: Props & { options: Item[]; active: string }) {
  const [choice, setChoice] = useState<{ id: string; value: string }>();
  const [expanded, setExpanded] = useState(false);
  const showAll =
    expanded ||
    options.slice(3).some((i) => i.id === active || i.id === choice?.id);
  return (
    <section className="readings" aria-labelledby="comparison-title">
      <div className="row">
        <h2 id="comparison-title" tabIndex={-1}>
          Floor vs Ceiling
        </h2>
        <small>{suggestionLabel(s.review.source)} only</small>
      </div>
      <p>Choose a reading to edit it as your decision.</p>
      <div className="pair">
        <h3>Lean</h3>
        <h3>Ambitious</h3>
        {options.map((item, n) => {
          const readings = s.review.items.find(
            (i) => i.id === item.id,
          )!.readings!;
          const words =
            item.quotes
              .filter((q) => q.text.length < 40)
              .map((q) => "“" + q.text + "”")
              .join(", ") || item.topic;
          return (
            <div
              className={
                "range" +
                (n >= 3 && !showAll ? " secondary" : "") +
                (active === item.id ? " current" : "")
              }
              id={"range-" + item.id}
              role="group"
              aria-label={item.topic}
              key={item.id}
            >
              {(["floor", "ceiling"] as const).map((key) => {
                const name = key === "floor" ? "Lean" : "Ambitious";
                return (
                  <button
                    key={key}
                    aria-label={
                      "Use " +
                      name +
                      " for " +
                      item.topic +
                      ": " +
                      readings[key]
                    }
                    disabled={!!choice}
                    onClick={() => {
                      const editor = document.querySelector<HTMLInputElement>(
                        ".decisions form input",
                      );
                      if (editor) return editor.focus();
                      setChoice({ id: item.id, value: readings[key] });
                    }}
                  >
                    <b>{words}</b>
                    {readings[key]}
                  </button>
                );
              })}
              {choice?.id === item.id && (
                <Editor
                  item={item}
                  suggestion={choice.value}
                  s={s}
                  update={update}
                  close={() => {
                    setChoice(undefined);
                    requestAnimationFrame(() =>
                      (
                        document
                          .getElementById("range-" + item.id)
                          ?.querySelector("button") ??
                        document.getElementById("comparison-title")
                      )?.focus(),
                    );
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
      {options.length > 3 && !showAll && (
        <button className="more-readings" onClick={() => setExpanded(true)}>
          Compare {options.length - 3} more
        </button>
      )}
    </section>
  );
}
export function ReviewScreen({
  s,
  update,
  navigate,
}: Props & { navigate: (tab: string) => void }) {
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

  const warning = list.find(openConflict);
  const pending = unchecked(s);
  const [scroll, setScroll] = useState(false);
  const pin = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(() =>
      node.style.setProperty("--height", node.offsetHeight + "px"),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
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
  function continueReview(remaining: Item[]) {
    const next = remaining[0];
    setSelected(next?.id ?? "");
    requestAnimationFrame(() => {
      const target = next
        ? document
            .getElementById("entry-" + next.id)
            ?.querySelector<HTMLButtonElement>(".approve")
        : document.querySelector<HTMLButtonElement>(".next-step button");
      target?.focus({ preventScroll: true });
      target
        ?.closest("article,.next-step")
        ?.scrollIntoView({ block: "nearest" });
      if (next && window.matchMedia("(min-width: 761px)").matches) {
        const mark = document.querySelector<HTMLElement>(
          ".message mark.active",
        );
        const panel = document.querySelector<HTMLElement>(".message");
        if (mark && panel)
          panel.scrollTop +=
            mark.getBoundingClientRect().top -
            panel.getBoundingClientRect().top -
            panel.clientHeight / 2;
      }
    });
  }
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
        const target =
          evidence ??
          document.getElementById(
            "source-" + list.find((i) => i.id === id)?.quotes[0]?.spanId,
          );
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: "nearest" });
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
        <aside ref={pin}>
          <details open className="message paper" ref={observeMessage}>
            <summary>
              Client message{" "}
              {scroll && <span className="scroll-cue">Scroll for more</span>}
            </summary>
            <small>
              Numbers show linked points. Dashed words may be vague.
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
                          id={"source-" + span.id}
                          aria-expanded={sentence === span.id}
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
                      {list
                        .filter((i) =>
                          i.quotes.some((q) => q.spanId === span.id),
                        )
                        .map((i) => (
                          <button key={i.id} onClick={() => select(i.id, true)}>
                            {i.topic} →
                          </button>
                        ))}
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
          {options.length > 0 && (
            <Comparison
              s={s}
              update={update}
              options={options}
              active={comparison}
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
          {!pending.length && (
            <div className="row next-step">
              <b>
                {questions(s).length
                  ? "Ready to ask the client?"
                  : "Ready to check the brief?"}
              </b>
              <button
                className="primary"
                onClick={() =>
                  navigate(questions(s).length ? "Questions" : "Brief")
                }
              >
                {questions(s).length ? "See questions" : "Open brief"}
              </button>
            </div>
          )}
          {pending.length > 0 && (
            <div className="row pending" id="pending-review" tabIndex={-1}>
              <b>Needs your OK · {pending.length}</b>
              <button
                disabled={pending.every((i) => !status(s, i).bulk)}
                onClick={() => {
                  update(approveAll(s), "Checked items approved");
                  continueReview(pending.filter((i) => !status(s, i).bulk));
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
                      afterApproval={() =>
                        continueReview(pending.filter((i) => i.id !== item.id))
                      }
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
                                const heading = document.getElementById(
                                  "range-" + item.id,
                                );
                                heading
                                  ?.querySelector("button")
                                  ?.focus({ preventScroll: true });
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
