"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useState,
  useMemo,
  type ComponentProps,
} from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCheck,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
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
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function Word(props: ComponentProps<"span">) {
  return (
    <span
      role="button"
      tabIndex={0}
      className="cursor-pointer whitespace-pre-wrap"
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

function statusBadgeVariant(
  label: string,
  pending: boolean,
): "verified" | "pending" | "warning" | "decision" | "secondary" {
  if (pending) return "pending";
  if (label === "confirmed") return "verified";
  if (label === "unclear") return "warning";
  if (label === "decision") return "decision";
  return "secondary";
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
      className="mt-3 flex flex-col gap-3 rounded-lg border border-border bg-muted/40 p-4"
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
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`topic-${item.id}`}>Topic</Label>
        <Input
          id={`topic-${item.id}`}
          name="topic"
          defaultValue={item.topic}
          required
          autoFocus
          className="bg-card"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`section-${item.id}`}>Section</Label>
          <select
            id={`section-${item.id}`}
            name="section"
            defaultValue={item.section}
            className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            {Section.options.map((k) => (
              <option key={k} value={k}>
                {headings[k]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`label-${item.id}`}>Label</Label>
          <select
            id={`label-${item.id}`}
            aria-label="Label"
            value={label}
            onChange={(e) => setLabel(e.target.value as Item["label"])}
            className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            {Object.entries(labels).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {(label === "confirmed" || label === "decision") && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`value-${item.id}`}>Wording</Label>
          <Input
            id={`value-${item.id}`}
            name="value"
            defaultValue={suggestion ?? item.value}
            required
            className="bg-card"
          />
        </div>
      )}

      {needsQuote && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`quote-${item.id}`}>Exact client quote</Label>
          <Textarea
            id={`quote-${item.id}`}
            name="quote"
            rows={2}
            className="bg-card"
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
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="submit" size="sm">
          Save item
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            close();
            requestAnimationFrame(
              () =>
                document
                  .getElementById("entry-" + item.id)
                  ?.querySelector<HTMLButtonElement>("[data-edit-btn]")
                  ?.focus() ?? undefined,
            );
          }}
        >
          Cancel
        </Button>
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
    () =>
      item.label === "unclear" || item.label === "missing"
        ? estimateItemRisk(item)
        : null,
    [item],
  );

  return (
    <article
      id={"entry-" + item.id}
      className={cn(
        "flex flex-col gap-2.5 px-4 py-4 transition-colors sm:px-5",
        selected && "bg-accent/60",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {review ? (
            <button
              type="button"
              aria-pressed={selected}
              onClick={select}
              className="topic mr-1 text-left text-sm font-semibold text-foreground transition-colors hover:text-brand"
            >
              {item.topic}
            </button>
          ) : (
            <h3 className="mr-1 text-sm font-semibold text-foreground">
              {item.topic}
            </h3>
          )}
          <Badge variant={statusBadgeVariant(effective.label, effective.pending)}>
            {itemLabel(item)}
            {effective.pending ? ": needs your OK" : ""}
          </Badge>
          {item.manual && <Badge variant="outline">Added by you</Badge>}
          {s.review.source === "fallback" && item.label === "missing" && (
            <Badge variant="secondary">Check manually</Badge>
          )}
          {review && risk && (
            <Badge variant="outline" className="font-mono tabular-nums">
              {risk.minDays} to {risk.maxDays}d swing
            </Badge>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="xs"
          data-edit-btn=""
          onClick={() => {
            setSuggestion(undefined);
            setEditing(!editing);
          }}
          aria-expanded={editing}
          className="shrink-0 text-muted-foreground hover:text-foreground"
        >
          <Pencil data-icon="inline-start" />
          Edit
        </Button>
      </div>

      {(item.topic !== item.value || item.evidence) && (
        <p className="text-sm leading-relaxed text-foreground/90">
          {valueOf(item)}
        </p>
      )}

      {effective.check && (
        <p className="text-xs font-medium text-amber-700">Check this quote</p>
      )}

      {item.wording && (
        <p className="text-xs font-medium text-amber-700">
          Your wording: You changed this wording. Check it still matches the
          quote.
        </p>
      )}

      {(review || item.label === "confirmed" || item.label === "unclear") &&
        evidenceLines(item).map((line, n) => (
          <blockquote
            key={n}
            className="rounded-r-md border-l-2 border-border bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground whitespace-pre-wrap"
          >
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
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {effective.pending && (
              <Button
                type="button"
                variant="brand"
                size="xs"
                onClick={(e) => {
                  e.currentTarget
                    .closest("article")
                    ?.querySelector("button")
                    ?.focus();
                  update(save(s, { ...item, approved: true }), "Approved");
                }}
              >
                <Check data-icon="inline-start" />
                Approve
              </Button>
            )}
            {source?.readings && !item.value && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    setSuggestion(source.readings!.floor);
                    setEditing(true);
                  }}
                >
                  Use Lean
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    setSuggestion(source.readings!.ceiling);
                    setEditing(true);
                  }}
                >
                  Use Ambitious
                </Button>
              </>
            )}
            {review && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="delete text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => update(remove(s, item.id), "Item deleted")}
              >
                <Trash2 data-icon="inline-start" />
                Delete
              </Button>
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

  const fetchContext = useCallback(
    async (signal?: AbortSignal) => {
      const threads = loadThreads();
      const res = await fetch("/api/context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: s.review.text, threads }),
        signal,
      });
      if (!res.ok) return null;
      return (await res.json()) as LiveContext;
    },
    [s.review.text],
  );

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
    <Card className="mt-6" aria-labelledby="lens-heading">
      <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <CardTitle id="lens-heading" className="flex items-center gap-2 text-lg">
            <Sparkles className="size-4 text-brand" />
            Project, Audience & Client Context
          </CardTitle>
          <CardDescription className="mt-1">
            Inferred from this request, live web context, and matching Commons
            threads. Never treated as a confirmed client fact.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="signal">{active.archetypeLabel}</Badge>
          <Badge variant={active.mode === "local" ? "secondary" : "verified"}>
            {loading ? "Scanning web + Commons…" : active.provider}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={loading}
            onClick={() => void runLiveContext()}
          >
            <RefreshCw
              data-icon="inline-start"
              className={cn(loading && "animate-spin")}
            />
            {loading ? "Refreshing…" : "Refresh"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-6 pt-5">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              Project & v1 Norms
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {active.project.summary}
            </p>
            <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-foreground/85">
              {active.project.v1Baseline.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="mt-2 text-xs font-semibold text-destructive">
              Watch for hidden traps
            </p>
            <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
              {active.project.hiddenTraps.map((trap) => (
                <li key={trap}>{trap}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              Target Audience & Usage
            </h3>
            <p className="text-sm font-medium text-foreground">
              {active.audience.heading}
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {active.audience.summary}
            </p>
            <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-foreground/85">
              {active.audience.surfaces.map((surf) => (
                <li key={surf}>{surf}</li>
              ))}
              {active.audience.constraints.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              Client Mindset & Framing
            </h3>
            <p className="text-sm font-medium text-foreground">
              {active.mindset.heading}
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {active.mindset.summary}
            </p>
            <blockquote className="mt-1 rounded-r-md border-l-2 border-brand bg-accent/60 px-3 py-2 text-xs leading-relaxed text-foreground">
              <strong>Framing tip:</strong> {active.mindset.framingAdvice}
            </blockquote>
          </div>
        </div>

        {active.suggestedOptions.length > 0 && (
          <>
            <Separator />
            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-foreground">
                Suggested boundary options for this client
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {active.suggestedOptions.map((opt) => (
                  <div
                    key={opt.decision}
                    className="rounded-lg border border-border bg-muted/40 p-3.5"
                  >
                    <div className="text-sm font-semibold text-foreground">
                      {opt.decision}
                    </div>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                      {opt.options.map((choice) => (
                        <li key={choice}>{choice}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {(active.matchedCommons.length > 0 || active.webSources.length > 0) && (
          <>
            <Separator />
            <div
              className={cn(
                "grid grid-cols-1 gap-6",
                active.matchedCommons.length > 0 &&
                  active.webSources.length > 0 &&
                  "lg:grid-cols-2",
              )}
            >
              {active.matchedCommons.length > 0 && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      Ingested from Commons ({active.matchedCommons.length})
                    </h3>
                    <Button variant="ghost" size="xs" asChild>
                      <Link href="/commons">
                        Open Commons
                        <ArrowUpRight data-icon="inline-end" />
                      </Link>
                    </Button>
                  </div>
                  <div
                    className={cn(
                      "grid grid-cols-1 gap-3",
                      active.webSources.length === 0 && "md:grid-cols-2",
                    )}
                  >
                    {active.matchedCommons.map((th) => (
                      <div
                        key={th.id}
                        className="rounded-lg border border-border bg-muted/40 p-3.5"
                      >
                        <div className="text-sm font-semibold leading-snug text-foreground">
                          {th.title}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                          {th.takeaway}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {active.webSources.length > 0 && (
                <div className="flex flex-col gap-3">
                  <h3 className="text-sm font-semibold text-foreground">
                    Live web sources
                  </h3>
                  <div className="flex flex-col gap-2">
                    {active.webSources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 p-3 text-sm font-medium text-brand transition-colors hover:bg-accent"
                      >
                        <span className="truncate">{src.title}</span>
                        <ExternalLink className="size-3.5 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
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
  const checkedCount = allItems.filter((item) =>
    Boolean(checked[item.id]),
  ).length;
  const totalCount = allItems.length;
  const checkedPct =
    totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  return (
    <div className="flex flex-col gap-6">
      {checklist && totalCount > 0 && (
        <Card aria-live="polite">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {checkedCount} of {totalCount} deliverables checked
              </span>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                ({checkedPct}%)
              </span>
            </div>
            <Progress value={checkedPct} className="w-full sm:max-w-xs" />
          </CardContent>
        </Card>
      )}

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {listGroups.map((g) => (
          <Card key={g.title} className="overflow-hidden">
            <CardHeader className="border-b border-border bg-muted/30 py-3.5">
              <CardTitle className="text-base">{g.title}</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {!g.items.length ? (
                <p className="px-5 py-4 text-sm text-muted-foreground">
                  Nothing yet
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {g.items.map((item) =>
                    checklist ? (
                      <div
                        key={item.id}
                        className={cn(
                          "flex items-start gap-3 px-4 py-3.5 transition-opacity sm:px-5",
                          checked[item.id] && "opacity-60",
                        )}
                      >
                        <input
                          type="checkbox"
                          id={"chk-" + item.id}
                          checked={Boolean(checked[item.id])}
                          onChange={(e) =>
                            setChecked({
                              ...checked,
                              [item.id]: e.target.checked,
                            })
                          }
                          className="mt-1 size-4 shrink-0 cursor-pointer accent-brand"
                        />
                        <label
                          htmlFor={"chk-" + item.id}
                          className="min-w-0 flex-1 cursor-pointer"
                        >
                          <div
                            className={cn(
                              "text-sm font-semibold text-foreground",
                              checked[item.id] && "line-through",
                            )}
                          >
                            {item.topic}
                            {(item.topic !== item.value || item.evidence) && (
                              <span className="font-normal text-muted-foreground">
                                {": " + valueOf(item)}
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <Badge
                              variant={statusBadgeVariant(
                                status(s, item).label,
                                status(s, item).pending,
                              )}
                            >
                              {itemLabel(item)}
                              {status(s, item).pending ? ": needs your OK" : ""}
                            </Badge>
                            {origin(item, s.review.source === "fallback") && (
                              <span>
                                {origin(item, s.review.source === "fallback")}
                              </span>
                            )}
                            {item.manual && (
                              <Badge variant="outline">Added by you</Badge>
                            )}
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
              )}
            </CardContent>
          </Card>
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
    <div className="flex flex-col gap-5">
      <Card>
        <CardContent className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="counts flex flex-wrap items-center gap-2">
            {(["confirmed", "unclear", "missing"] as const).map((label) => {
              const count = list.filter(
                (item) => status(s, item).label === label,
              ).length;
              return (
                <Button
                  key={label}
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!count}
                  onClick={() =>
                    document.getElementById("group-" + label)?.focus()
                  }
                  className={cn(
                    "font-semibold tabular-nums",
                    label === "confirmed" && "text-emerald-700",
                    label === "unclear" && "text-red-700",
                    label === "missing" && "text-muted-foreground",
                  )}
                >
                  {count} {label}
                </Button>
              );
            })}
          </div>

          {pending.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-semibold tabular-nums text-emerald-700">
                Needs your OK ({pending.length})
              </span>
              <Button
                type="button"
                variant="brand"
                size="sm"
                disabled={pending.every((i) => !status(s, i).bulk)}
                onClick={() => {
                  update(approveAll(s), "Checked items approved");
                  document.querySelector<HTMLElement>(".topic")?.focus();
                }}
              >
                <CheckCheck data-icon="inline-start" />
                Approve all
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="split grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:sticky lg:top-20 lg:col-span-5">
          <Card className="overflow-hidden">
            <details
              open
              className="message max-h-[75vh] overflow-y-auto p-4 sm:p-5"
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
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-foreground">
                <span>Client message</span>
                {scroll && <Badge variant="secondary">Scroll for more</Badge>}
              </summary>

              <p className="mt-1.5 text-xs text-muted-foreground">
                Select a sentence number to add its exact words. Dashed words
                are vague.
              </p>

              <div className="mt-3 divide-y divide-border border-t border-border">
                {message
                  .filter((line) => line.parts.length)
                  .map(({ span, parts }, n) => (
                    <div
                      key={n}
                      className={cn(
                        "grid grid-cols-[44px_minmax(0,1fr)] gap-2 py-3 text-sm leading-relaxed",
                        span?.speaker === "builder"
                          ? "text-muted-foreground/70"
                          : "text-foreground",
                      )}
                    >
                      <div className="pt-0.5">
                        {span && (
                          <b>
                            {span.speaker === "client" ? (
                              <button
                                type="button"
                                aria-pressed={sentence === span.id}
                                onClick={() =>
                                  setSentence(
                                    sentence === span.id ? "" : span.id,
                                  )
                                }
                                className={cn(
                                  "rounded-[4px] border px-1.5 py-0.5 font-mono text-xs font-semibold transition-colors",
                                  sentence === span.id
                                    ? "border-brand bg-brand text-white"
                                    : "border-transparent bg-muted text-brand hover:border-brand/40",
                                )}
                              >
                                {span.id}
                              </button>
                            ) : (
                              <div className="flex flex-col font-mono text-[11px] font-medium text-muted-foreground">
                                <span>{span.id}</span>
                                <span className="font-sans text-[10px]">
                                  Builder
                                </span>
                              </div>
                            )}
                          </b>
                        )}
                      </div>

                      <div className="min-w-0 whitespace-pre-wrap break-words">
                        {parts.map((part, k) => {
                          const id = part.ids.find((itemId) =>
                            list.some((i) => i.id === itemId),
                          );
                          if (!part.ids.length || !part.text.trim()) {
                            return <span key={k}>{part.text}</span>;
                          }
                          const isActive =
                            part.ids.includes(selected) && Boolean(selected);
                          return (
                            <mark
                              key={k}
                              className={cn(
                                part.solid && part.vague < 0
                                  ? "proof-mark"
                                  : "proof-mark-dashed",
                                isActive && "active proof-mark-active",
                              )}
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
                                        bounds.bottom + 4,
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
                          <div className="mt-2">
                            <Button
                              type="button"
                              variant="brand"
                              size="xs"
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
                                (i) =>
                                  i.manual && i.quotes[0].spanId === span.id,
                              )}
                            >
                              Add as confirmed
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
              </div>

              <div
                popover="auto"
                id="word-menu"
                style={{ left: position.left, top: position.top }}
                className="rounded-md border border-border bg-popover p-1.5 shadow-md"
                onToggle={(e) => {
                  if (e.newState === "closed") setWord(undefined);
                }}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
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
                </Button>
              </div>
            </details>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
          {warning && (
            <Card
              className="conflict border-red-200 bg-red-50/60"
              aria-labelledby="conflict-title"
            >
              <CardHeader className="pb-3">
                <CardTitle
                  id="conflict-title"
                  className="flex items-center gap-2 text-base text-red-700"
                >
                  <AlertTriangle className="size-4" />
                  These may clash
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 pt-0">
                {(() => {
                  const clashLines = evidenceLines(warning);
                  if (clashLines.length >= 2) {
                    return (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {clashLines.map((line, n) => (
                          <div
                            key={n}
                            className="rounded-md border border-red-200 bg-card p-3 text-sm text-foreground"
                          >
                            <div className="mb-1 text-[11px] font-semibold text-red-700">
                              {n === 0
                                ? "Requested scope"
                                : n === 1
                                  ? "Colliding constraint"
                                  : `Quote ${n + 1}`}
                            </div>
                            <div className="leading-relaxed">{line}</div>
                          </div>
                        ))}
                      </div>
                    );
                  }
                  return clashLines.map((line, n) => (
                    <blockquote
                      key={n}
                      className="rounded-r-md border-l-2 border-red-500 bg-card px-3 py-2 text-sm text-foreground"
                    >
                      {line}
                    </blockquote>
                  ));
                })()}
                <p className="text-xs text-muted-foreground">
                  Agree what comes first. This is our warning, not something the
                  client said.
                </p>
              </CardContent>
            </Card>
          )}

          {pending.length > 0 && pending.every((i) => !status(s, i).bulk) && (
            <p className="text-xs font-medium text-amber-700">
              Some claims lack a full second-stage check. Review each quote
              individually before approving.
            </p>
          )}

          {(["confirmed", "unclear", "missing", "decision"] as const).map(
            (label) => {
              const group = list.filter((i) => status(s, i).label === label);
              if (!group.length) return null;
              const isOpen = label === "unclear" || label === "missing";
              return (
                <Card key={label} className="overflow-hidden">
                  <CardHeader className="border-b border-border bg-muted/30 py-3">
                    <CardTitle
                      id={"group-" + label}
                      tabIndex={-1}
                      className={cn(
                        "text-base outline-none",
                        isOpen ? "text-red-700" : "text-foreground",
                      )}
                    >
                      {labels[label]} ({group.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="divide-y divide-border p-0">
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
                  </CardContent>
                </Card>
              );
            },
          )}

          {adding ? (
            <Card>
              <CardContent className="p-4">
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
              </CardContent>
            </Card>
          ) : (
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="add-item"
                onClick={() => setAdding(true)}
              >
                <Plus data-icon="inline-start" />
                Add item
              </Button>
            </div>
          )}

          {openWithReadings.length > 0 && (
            <Card aria-labelledby="gap-heading">
              <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <CardTitle id="gap-heading" className="text-base">
                    Expectation Gaps (Lean vs Ambitious)
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {suggestionLabel(s.review.source)}: private to you, never
                    copied into client messages.
                  </CardDescription>
                </div>

                <div className="flex items-center gap-2">
                  <Label
                    htmlFor="private-day-rate"
                    className="shrink-0 text-xs text-muted-foreground"
                  >
                    Private day rate (₹)
                  </Label>
                  <Input
                    id="private-day-rate"
                    type="number"
                    min="0"
                    step="500"
                    placeholder="Optional"
                    value={dayRate}
                    onChange={(e) => setDayRate(e.target.value)}
                    aria-label="Private day rate in rupees"
                    className="h-8 w-28 font-mono text-xs tabular-nums"
                  />
                </div>
              </CardHeader>

              <CardContent className="flex flex-col gap-4 pt-4">
                <p className="text-sm tabular-nums text-muted-foreground">
                  Unresolved effort swing:{" "}
                  <strong className="text-foreground">
                    {totalSwing.min} to {totalSwing.max} days
                  </strong>
                  {numericRate > 0 && (
                    <>
                      {" "}
                      (private rework exposure:{" "}
                      <strong className="text-red-700">
                        ₹
                        {Math.round(
                          totalSwing.min * numericRate,
                        ).toLocaleString("en-IN")}{" "}
                        to ₹
                        {Math.round(
                          totalSwing.max * numericRate,
                        ).toLocaleString("en-IN")}
                      </strong>
                      )
                    </>
                  )}
                </p>

                {/* Desktop Table */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[22%]">Open point</TableHead>
                        <TableHead>Lean (Floor)</TableHead>
                        <TableHead>Ambitious (Ceiling)</TableHead>
                        <TableHead className="w-[120px]">Swing</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {openWithReadings.map(({ item, readings, risk }) => {
                        const maxReference = Math.max(
                          6,
                          ...openWithReadings.map((r) => r.risk.maxDays),
                        );
                        const pct = Math.min(
                          100,
                          Math.max(
                            14,
                            Math.round((risk.maxDays / maxReference) * 100),
                          ),
                        );
                        return (
                          <TableRow key={item.id}>
                            <TableCell className="align-top font-semibold text-foreground whitespace-normal">
                              {item.topic}
                            </TableCell>
                            <TableCell className="align-top text-xs leading-relaxed text-muted-foreground whitespace-normal">
                              {readings!.floor}
                            </TableCell>
                            <TableCell className="align-top text-xs leading-relaxed text-muted-foreground whitespace-normal">
                              {readings!.ceiling}
                            </TableCell>
                            <TableCell className="align-top tabular-nums">
                              <div className="flex flex-col gap-1.5">
                                <span className="font-mono text-xs font-medium text-foreground">
                                  {risk.minDays} to {risk.maxDays}d
                                </span>
                                <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-muted">
                                  <div
                                    className={cn(
                                      "h-full",
                                      risk.maxDays >= 4
                                        ? "bg-red-600"
                                        : "bg-brand",
                                    )}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile Stacked Cards (Zero cramped tables on 375px) */}
                <div className="flex flex-col gap-3 md:hidden">
                  {openWithReadings.map(({ item, readings, risk }) => {
                    const maxReference = Math.max(
                      6,
                      ...openWithReadings.map((r) => r.risk.maxDays),
                    );
                    const pct = Math.min(
                      100,
                      Math.max(
                        14,
                        Math.round((risk.maxDays / maxReference) * 100),
                      ),
                    );
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/30 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {item.topic}
                          </span>
                          <Badge
                            variant={risk.maxDays >= 4 ? "warning" : "signal"}
                            className="font-mono tabular-nums"
                          >
                            {risk.minDays} to {risk.maxDays}d
                          </Badge>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-muted">
                          <div
                            className={cn(
                              "h-full",
                              risk.maxDays >= 4 ? "bg-red-600" : "bg-brand",
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="grid grid-cols-1 gap-2 text-xs">
                          <div>
                            <span className="font-semibold text-foreground">
                              Lean:{" "}
                            </span>
                            <span className="text-muted-foreground">
                              {readings!.floor}
                            </span>
                          </div>
                          <div>
                            <span className="font-semibold text-foreground">
                              Ambitious:{" "}
                            </span>
                            <span className="text-muted-foreground">
                              {readings!.ceiling}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
