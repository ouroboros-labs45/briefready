import Link from "next/link";
import { useCallback, useEffect, useState, useMemo, type ComponentProps } from "react";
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
import { estimateItemRisk, inferContext } from "@/lib/context";
import {
  loadThreads,
  matchCommonsForRequest,
  SEED_THREADS,
} from "@/lib/commons";
import type { LiveContext } from "@/lib/server/context-ai";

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
      className="inline-editor"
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
      <label className="field">
        Topic
        <input name="topic" defaultValue={item.topic} required autoFocus />
      </label>
      <div className="editor-grid">
        <label className="field">
          Section
          <select name="section" defaultValue={item.section}>
            {Section.options.map((k) => (
              <option key={k} value={k}>
                {headings[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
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
      </div>
      {(label === "confirmed" || label === "decision") && (
        <label className="field">
          Wording
          <input
            name="value"
            defaultValue={suggestion ?? item.value}
            required
          />
        </label>
      )}
      {needsQuote && (
        <label className="field">
          Exact client quote
          <textarea
            name="quote"
            rows={2}
            placeholder={
              item.quotes.length
                ? "Leave blank to keep the quotes above"
                : "Paste exact words from one client sentence"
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
      <div className="entry-actions">
        <button className="primary">Save item</button>
        <button
          type="button"
          className="ghost"
          onClick={() => {
            close();
            requestAnimationFrame(
              () =>
                document
                  .getElementById("entry-" + item.id)
                  ?.querySelector<HTMLButtonElement>(".entry-top button:last-child")
                  ?.focus() ?? undefined,
            );
          }}
        >
          Cancel
        </button>
      </div>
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
  const risk = useMemo(
    () => (item.label === "unclear" || item.label === "missing" ? estimateItemRisk(item) : null),
    [item],
  );

  return (
    <article
      className={selected ? "entry-row selected" : "entry-row"}
      id={"entry-" + item.id}
    >
      <div className="entry-top">
        <div className="entry-title-group">
          {review ? (
            <button
              aria-pressed={selected}
              onClick={select}
              className="topic-btn topic"
            >
              {item.topic}
            </button>
          ) : (
            <h3>{item.topic}</h3>
          )}
          <span
            className={
              "stamp " +
              effective.label +
              (effective.pending ? " pending-confirmation" : "")
            }
          >
            {itemLabel(item)}
            {effective.pending ? ": needs your OK" : ""}
          </span>
          {item.manual && <span className="stamp">Added by you</span>}
          {s.review.source === "fallback" && item.label === "missing" && (
            <span className="stamp missing">Check manually</span>
          )}
          {review && risk && (
            <span className="stamp num">
              {risk.minDays} to {risk.maxDays}d swing
            </span>
          )}
        </div>
        <button
          className="ghost"
          onClick={() => {
            setSuggestion(undefined);
            setEditing(!editing);
          }}
          aria-expanded={editing}
        >
          Edit
        </button>
      </div>

      {(item.topic !== item.value || item.evidence) && (
        <p className="entry-value">{valueOf(item)}</p>
      )}
      {effective.check && <p className="drift-note">Check this quote</p>}
      {item.wording && (
        <p className="drift-note">
          Your wording: You changed this wording. Check it still matches the
          quote.
        </p>
      )}
      {(review || item.label === "confirmed" || item.label === "unclear") &&
        evidenceLines(item).map((line, n) => (
          <blockquote className="quote-block" key={n}>
            {line}
          </blockquote>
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
          <div className="entry-actions">
            {effective.pending && (
              <button
                className="signal"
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
            {source?.readings && !item.value && (
              <>
                <button
                  onClick={() => {
                    setSuggestion(source.readings!.floor);
                    setEditing(true);
                  }}
                >
                  Use Lean
                </button>
                <button
                  onClick={() => {
                    setSuggestion(source.readings!.ceiling);
                    setEditing(true);
                  }}
                >
                  Use Ambitious
                </button>
              </>
            )}
            {review && (
              <button
                className="danger-ghost delete"
                onClick={() => update(remove(s, item.id), "Item deleted")}
              >
                Delete
              </button>
            )}
          </div>
        )
      )}
    </article>
  );
}

function ContextLensPanel({ s }: { s: State }) {
  const localBase = useMemo(() => inferContext(s.review), [s.review]);
  const [live, setLive] = useState<LiveContext | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchContext = useCallback(async (signal?: AbortSignal) => {
    const threads = loadThreads();
    const res = await fetch("/api/context", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: s.review.text, threads }),
      signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as LiveContext;
  }, [s.review.text]);

  const runLiveContext = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchContext();
      if (data) setLive(data);
    } catch {
      // Keep clean local fallback silently on offline error.
    } finally {
      setLoading(false);
    }
  }, [fetchContext]);

  useEffect(() => {
    const controller = new AbortController();
    fetchContext(controller.signal)
      .then((data) => {
        if (data && !controller.signal.aborted) setLive(data);
      })
      .catch(() => {
        // Keep clean local fallback silently on offline error.
      });
    return () => controller.abort();
  }, [fetchContext]);

  const active = live ?? {
    mode: "local" as const,
    provider: "Local intelligence + Commons index",
    archetype: localBase.archetype,
    archetypeLabel: localBase.archetypeLabel,
    project: localBase.project,
    audience: localBase.audience,
    mindset: localBase.mindset,
    suggestedOptions: [],
    webSources: [],
    matchedCommons: matchCommonsForRequest(
      s.review.text,
      localBase.archetype,
      SEED_THREADS,
    ).map((t) => ({
      id: t.id,
      group: t.group,
      title: t.title,
      author: t.author,
      takeaway: t.takeaways[0] ?? t.body.slice(0, 140),
    })),
  };

  return (
    <section className="surface lens-panel" aria-labelledby="lens-heading">
      <div className="entry-top">
        <div>
          <h2 id="lens-heading">Project, Audience & Client Context</h2>
          <p style={{ marginTop: 4, fontSize: "0.875rem", color: "var(--ink-3)" }}>
            Inferred from this request, live web context, and matching Commons threads. Never treated as a confirmed client fact.
          </p>
        </div>
        <div className="action-row">
          <span className="stamp signal-mark">{active.archetypeLabel}</span>
          <span className={active.mode === "local" ? "stamp" : "stamp confirmed"}>
            {loading ? "Scanning web + Commons…" : active.provider}
          </span>
          <button
            type="button"
            className="ghost"
            disabled={loading}
            onClick={() => void runLiveContext()}
          >
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      <div className="lens-grid">
        <div className="lens-col">
          <h3>Project & v1 Norms</h3>
          <p style={{ fontSize: "0.875rem" }}>{active.project.summary}</p>
          <ul>
            {active.project.v1Baseline.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--warn)", marginTop: 8 }}>
            Watch for hidden traps
          </p>
          <ul>
            {active.project.hiddenTraps.map((trap) => (
              <li key={trap}>{trap}</li>
            ))}
          </ul>
        </div>
        <div className="lens-col">
          <h3>Target Audience & Usage</h3>
          <p style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--ink)" }}>
            {active.audience.heading}
          </p>
          <p style={{ fontSize: "0.875rem" }}>{active.audience.summary}</p>
          <ul>
            {active.audience.surfaces.map((surf) => (
              <li key={surf}>{surf}</li>
            ))}
            {active.audience.constraints.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
        <div className="lens-col">
          <h3>Client Mindset & Framing</h3>
          <p style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--ink)" }}>
            {active.mindset.heading}
          </p>
          <p style={{ fontSize: "0.875rem" }}>{active.mindset.summary}</p>
          <blockquote className="quote-block" style={{ marginTop: 8 }}>
            Framing tip: {active.mindset.framingAdvice}
          </blockquote>
        </div>
      </div>

      {active.suggestedOptions.length > 0 && (
        <div className="context-band">
          <h3>Suggested boundary options for this client</h3>
          <div className="options-grid">
            {active.suggestedOptions.map((opt) => (
              <div key={opt.decision} className="surface-inset" style={{ padding: 12 }}>
                <div style={{ fontWeight: 600, fontSize: "0.875rem", color: "var(--ink)" }}>
                  {opt.decision}
                </div>
                <ul className="commons-points" style={{ marginTop: 8 }}>
                  {opt.options.map((choice) => (
                    <li key={choice}>{choice}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {(active.matchedCommons.length > 0 || active.webSources.length > 0) && (
        <div className="context-band">
          <div
            className={
              active.matchedCommons.length > 0 && active.webSources.length > 0
                ? "editor-grid"
                : undefined
            }
          >
            {active.matchedCommons.length > 0 && (
              <div>
                <div className="entry-top" style={{ marginBottom: 8 }}>
                  <h3>Ingested from Commons ({active.matchedCommons.length})</h3>
                  <Link href="/commons" className="pillar-link" style={{ marginTop: 0 }}>
                    Open Commons
                  </Link>
                </div>
                <div
                  className={
                    active.webSources.length > 0
                      ? undefined
                      : "commons-ingested-grid"
                  }
                  style={
                    active.webSources.length > 0
                      ? { display: "grid", gap: 8 }
                      : undefined
                  }
                >
                  {active.matchedCommons.map((th) => (
                    <div key={th.id} className="surface-inset" style={{ padding: 12 }}>
                      <div style={{ fontWeight: 600, fontSize: "0.875rem", color: "var(--ink)" }}>
                        {th.title}
                      </div>
                      <p style={{ fontSize: "0.8125rem", marginTop: 4 }}>
                        {th.takeaway}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {active.webSources.length > 0 && (
              <div>
                <h3 style={{ marginBottom: 8 }}>Live web sources</h3>
                <div style={{ display: "grid", gap: 8 }}>
                  {active.webSources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="surface-inset"
                      style={{
                        padding: 12,
                        display: "block",
                        textDecoration: "none",
                        color: "var(--signal)",
                        fontSize: "0.875rem",
                        fontWeight: 500,
                      }}
                    >
                      {src.title}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function Brief({
  s,
  update,
  checklist,
}: Props & { checklist: boolean }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const listGroups = groups(s, checklist);
  const allItems = listGroups.flatMap((g) => g.items);
  const checkedCount = allItems.filter((item) => Boolean(checked[item.id])).length;
  const totalCount = allItems.length;
  const checkedPct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  return (
    <div>
      {checklist && totalCount > 0 && (
        <div className="progress-strip" aria-live="polite">
          <div>
            <span className="num" style={{ fontWeight: 600, color: "var(--ink)", fontSize: "0.875rem" }}>
              {checkedCount} of {totalCount} deliverables checked
            </span>
            <span className="num" style={{ marginLeft: 8, fontSize: "0.8125rem", color: "var(--ink-3)" }}>
              ({checkedPct}%)
            </span>
          </div>
          <div className="progress-track" aria-hidden="true">
            <div
              className="progress-fill"
              style={{ transform: `scaleX(${checkedPct / 100})` }}
            />
          </div>
        </div>
      )}
      <section className="brief-grid">
        {listGroups.map((g) => (
          <div key={g.title} className="brief-section">
            <h2>{g.title}</h2>
            {!g.items.length && (
              <p style={{ padding: "12px 0", fontSize: "0.875rem", color: "var(--ink-3)" }}>
                Nothing yet
              </p>
            )}
            {g.items.map((item) =>
              checklist ? (
                <div
                  className={checked[item.id] ? "check-item checked" : "check-item"}
                  key={item.id}
                >
                  <input
                    type="checkbox"
                    id={"chk-" + item.id}
                    checked={Boolean(checked[item.id])}
                    onChange={(e) =>
                      setChecked({ ...checked, [item.id]: e.target.checked })
                    }
                  />
                  <label htmlFor={"chk-" + item.id} className="check-body" style={{ cursor: "pointer" }}>
                    <div style={{ fontWeight: 600, color: "var(--ink)", fontSize: "0.9375rem" }}>
                      {item.topic}
                      {(item.topic !== item.value || item.evidence) && (
                        <span style={{ fontWeight: 400, color: "var(--ink-2)" }}>
                          {": " + valueOf(item)}
                        </span>
                      )}
                    </div>
                    <div className="check-meta">
                      <span
                        className={
                          "stamp " +
                          status(s, item).label +
                          (status(s, item).pending ? " pending-confirmation" : "")
                        }
                      >
                        {itemLabel(item)}
                        {status(s, item).pending ? ": needs your OK" : ""}
                      </span>
                      {origin(item, s.review.source === "fallback") && (
                        <span>{origin(item, s.review.source === "fallback")}</span>
                      )}
                      {item.manual && <span className="stamp">Added by you</span>}
                    </div>
                  </label>
                </div>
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
      {!checklist && <ContextLensPanel s={s} />}
    </div>
  );
}

export function ReviewScreen({ s, update }: Props) {
  const [selected, setSelected] = useState("");
  const [adding, setAdding] = useState(false);
  const [dayRate, setDayRate] = useState("");
  const message = useMemo(() => lines(s), [s]);
  const list = items(s);
  const warning = list.find(openConflict);
  const pending = unchecked(s);
  const [scroll, setScroll] = useState(false);
  const [sentence, setSentence] = useState("");
  const [word, setWord] = useState<number>();
  const [position, setPosition] = useState({ left: 0, top: 0 });

  const openWithReadings = list
    .filter((i) => i.label === "unclear" || i.label === "missing")
    .map((i) => ({
      item: i,
      readings: s.review.items.find((r) => r.id === i.id)?.readings ?? null,
      risk: estimateItemRisk(i),
    }))
    .filter((row) => row.readings);

  const numericRate = Number(dayRate) > 0 ? Number(dayRate) : 0;
  const totalSwing = {
    min: openWithReadings.reduce((sum, r) => sum + r.risk.minDays, 0),
    max: openWithReadings.reduce((sum, r) => sum + r.risk.maxDays, 0),
  };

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
      <div className="summary-strip">
        <div className="summary-counts counts">
          {(["confirmed", "unclear", "missing"] as const).map((label) => {
            const count = list.filter(
              (item) => status(s, item).label === label,
            ).length;
            const tone =
              label === "confirmed"
                ? "ok-text"
                : label === "unclear"
                  ? "warn-text"
                  : "";
            return (
              <button
                key={label}
                className={"count-btn " + tone}
                disabled={!count}
                onClick={() => document.getElementById("group-" + label)?.focus()}
              >
                {count} {label}
              </button>
            );
          })}
        </div>
        {pending.length > 0 && (
          <div className="action-row">
            <span style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--verified)" }} className="num">
              Needs your OK ({pending.length})
            </span>
            <button
              className="signal"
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
      </div>

      <div className="split">
        <details
          open
          className="evidence-pane message"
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
            <span>Client message</span>
            {scroll && (
              <span className="stamp">Scroll for more</span>
            )}
          </summary>
          <p className="evidence-hint">
            Select a sentence number to add its exact words. Dashed words are vague.
          </p>
          <div style={{ marginTop: 12 }}>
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
                          className="span-pick"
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
                    if (!part.ids.length || !part.text.trim()) {
                      return <span key={k}>{part.text}</span>;
                    }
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
                                  bounds.bottom + 4,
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
                    <div className="span-action">
                      <button
                        className="signal"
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
          </div>

          <div
            popover="auto"
            id="word-menu"
            style={{
              ...position,
              padding: "6px",
              border: "1px solid var(--line-strong)",
              borderRadius: "var(--r-control)",
              background: "var(--sheet)",
            }}
            onToggle={(e) => {
              if (e.newState === "closed") setWord(undefined);
            }}
          >
            <button
              className="ghost"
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

        <div>
          {warning && (
            <section className="clash-box conflict" aria-labelledby="conflict-title">
              <h2 id="conflict-title">These may clash</h2>
              {(() => {
                const lines = evidenceLines(warning);
                if (lines.length >= 2) {
                  return (
                    <div className="clash-grid">
                      {lines.map((line, n) => (
                        <div className="clash-side" key={n}>
                          <div className="clash-side-label">
                            {n === 0 ? "Requested scope" : n === 1 ? "Colliding constraint" : `Quote ${n + 1}`}
                          </div>
                          <div>{line}</div>
                        </div>
                      ))}
                    </div>
                  );
                }
                return lines.map((line, n) => <blockquote key={n}>{line}</blockquote>);
              })()}
              <p className="clash-foot">
                Agree what comes first. This is our warning, not something the
                client said.
              </p>
            </section>
          )}

          {pending.length > 0 && pending.every((i) => !status(s, i).bulk) && (
            <p className="drift-note" style={{ marginBottom: 16 }}>
              Some claims lack a full second-stage check. Review each quote individually before approving.
            </p>
          )}

          {(["confirmed", "unclear", "missing", "decision"] as const).map(
            (label) => {
              const group = list.filter((i) => status(s, i).label === label);
              if (!group.length) return null;
              const isOpen = label === "unclear" || label === "missing";
              return (
                <section key={label} className="group-block">
                  <div className={isOpen ? "group-head warn-head" : "group-head"}>
                    <h2 id={"group-" + label} tabIndex={-1}>
                      {labels[label]} ({group.length})
                    </h2>
                  </div>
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
                </section>
              );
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

          {openWithReadings.length > 0 && (
            <section className="surface readings-panel" aria-labelledby="gap-heading">
              <div className="readings-header">
                <div>
                  <h2 id="gap-heading">Expectation Gaps (Lean vs Ambitious)</h2>
                  <p style={{ marginTop: 4, fontSize: "0.8125rem", color: "var(--ink-3)" }}>
                    {suggestionLabel(s.review.source)}: private to you, never copied into client messages.
                  </p>
                </div>
                <label className="rate-control">
                  <span>Private day rate (₹)</span>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    placeholder="Optional"
                    value={dayRate}
                    onChange={(e) => setDayRate(e.target.value)}
                    aria-label="Private day rate in rupees"
                  />
                </label>
              </div>
              <p className="num" style={{ marginTop: 12, fontSize: "0.875rem", color: "var(--ink-2)" }}>
                Unresolved effort swing:{" "}
                <strong style={{ color: "var(--ink)" }}>
                  {totalSwing.min} to {totalSwing.max} days
                </strong>
                {numericRate > 0 && (
                  <>
                    {" "}
                    (private rework exposure:{" "}
                    <strong style={{ color: "var(--warn)" }}>
                      ₹{Math.round(totalSwing.min * numericRate).toLocaleString("en-IN")} to ₹
                      {Math.round(totalSwing.max * numericRate).toLocaleString("en-IN")}
                    </strong>
                    )
                  </>
                )}
              </p>
              <table className="readings-table">
                <thead>
                  <tr>
                    <th>Open point</th>
                    <th>Lean (Floor)</th>
                    <th>Ambitious (Ceiling)</th>
                    <th>Swing</th>
                  </tr>
                </thead>
                <tbody>
                  {openWithReadings.map(({ item, readings, risk }) => {
                    const maxReference = Math.max(
                      6,
                      ...openWithReadings.map((r) => r.risk.maxDays),
                    );
                    const pct = Math.min(
                      100,
                      Math.max(14, Math.round((risk.maxDays / maxReference) * 100)),
                    );
                    return (
                      <tr key={item.id}>
                        <td>{item.topic}</td>
                        <td>{readings!.floor}</td>
                        <td>{readings!.ceiling}</td>
                        <td className="num" style={{ whiteSpace: "nowrap" }}>
                          <div className="swing-meter">
                            <span>
                              {risk.minDays} to {risk.maxDays}d
                            </span>
                            <div className="swing-track" aria-hidden="true">
                              <div
                                className={
                                  risk.maxDays >= 4 ? "swing-fill high" : "swing-fill"
                                }
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
