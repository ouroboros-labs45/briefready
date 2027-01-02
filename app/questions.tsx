"use client";

import { useCallback, useRef, useState } from "react";
import { Check, Pencil, RotateCcw, Trash2 } from "lucide-react";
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
import { clientAnswer, valueOf, evidenceLines } from "@/lib/output";
import type { Props } from "./review";
import type { Question } from "@/lib/contract";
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
import { Separator } from "@/components/ui/separator";

function QuestionRow({
  s,
  update,
  q,
  index,
}: Props & { q: Question; index: number }) {
  const [editing, setEditing] = useState(false);

  return (
    <Card id={"question-" + q.id}>
      <CardContent className="p-4 sm:p-5">
        {editing ? (
          <form
            className="flex flex-col gap-3"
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
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`q-text-${q.id}`}>Question {index + 1}</Label>
              <Input
                id={`q-text-${q.id}`}
                name="question"
                required
                autoFocus
                defaultValue={q.text}
              />
            </div>

            {q.options.map((o) => (
              <div className="flex flex-col gap-1.5" key={o.id}>
                <Label htmlFor={`q-opt-${q.id}-${o.id}`}>Option {o.id}</Label>
                <Input
                  id={`q-opt-${q.id}-${o.id}`}
                  required
                  name={o.id}
                  defaultValue={o.text}
                />
              </div>
            ))}

            <div className="flex items-center gap-2 pt-1">
              <Button type="submit" size="sm">
                Save question
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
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
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <h3 className="flex items-baseline gap-2 text-base font-semibold leading-snug text-foreground">
                <span className="font-mono text-sm text-brand">
                  {index + 1}.
                </span>
                <span>{q.text}</span>
              </h3>

              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setEditing(true)}
                >
                  <Pencil data-icon="inline-start" />
                  Edit question
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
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
                  <Trash2 data-icon="inline-start" />
                  Remove
                </Button>
              </div>
            </div>

            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {q.options.map((o) => (
                <li
                  key={o.id}
                  className="flex items-baseline gap-2 rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-foreground"
                >
                  <span className="font-mono text-xs font-semibold text-brand">
                    {o.id}.
                  </span>
                  <span className="leading-snug">{o.text}</span>
                </li>
              ))}
            </ul>

            <p className="text-xs leading-relaxed text-muted-foreground">
              <strong className="font-medium text-foreground">
                Why this matters:
              </strong>{" "}
              {q.why}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function Questions({ s, update }: Props) {
  const text = s.replyDraft ?? "";
  const setText = (value: string) => update(draftReply(s, value), "");
  const edit = useRef({ type: "", whole: false });
  const replaced = useRef<typeof s>(undefined);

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
    <div className="flex flex-col gap-5">
      {s.rounds && (
        <Card>
          <CardContent className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-foreground">
              <span>Reply round</span>
              <select
                value={round}
                onChange={(e) => switchRound(Number(e.target.value))}
                className="h-8 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              >
                {round === 0 && <option value="0">Current questions</option>}
                {s.rounds.map((r, n) => (
                  <option key={n} value={n + 1}>
                    Round {n + 1} (
                    {new Date(r.date + "T12:00").toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                    })}
                    )
                  </option>
                ))}
              </select>
            </label>
            {changed(s) && (
              <span className="text-xs font-medium text-amber-700">
                Changed since you copied. Replies still match the copied
                version: copy questions again to update.
              </span>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section className="flex flex-col gap-4 lg:col-span-7">
          {!list.length ? (
            <Card>
              <CardContent className="p-6 text-sm font-medium text-emerald-700">
                All questions are settled.
              </CardContent>
            </Card>
          ) : (
            list.map((q, index) => (
              <QuestionRow
                key={q.id}
                q={q}
                index={index}
                s={s}
                update={update}
              />
            ))
          )}
        </section>

        <Card className="reply lg:sticky lg:top-20 lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Client’s reply</CardTitle>
            <CardDescription>
              Paste replies like 1A, 2B or numbered lines. Approve each answer
              before it updates the brief.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reply">Paste their answer</Label>
              <Textarea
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
                    const { replyDraft, replyRound, draftQuestions } = other;
                    update({ ...s, replyDraft, replyRound, draftQuestions }, "");
                  } else update(draftReply(s, value, whole), "");
                }}
              />
            </div>

            {text && latest > round && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>
                  {round
                    ? "Reply for round " + round
                    : "Reply from before copying"}
                  .
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => switchRound(latest)}
                >
                  Match to round {latest}
                </Button>
              </div>
            )}

            {matches.length > 0 && (
              <div className="flex flex-col divide-y divide-border border-t border-border">
                {matches.map(
                  ({ raw, question: matched, reply: answer, unclear }, n) => {
                    const question =
                      matched ?? sent.find((q) => q.id === manual[n]);
                    const reply =
                      answer ??
                      (question &&
                        assign(raw, question, sent.indexOf(question) + 1));

                    if (!reply || !question) {
                      return (
                        <div className="flex flex-col gap-2 py-3" key={n}>
                          <p className="text-xs font-medium text-amber-700">
                            {unclear ? "Not a clear answer" : "Unmatched"}:{" "}
                            {raw}
                          </p>
                          {sent.some((q) => assign(raw, q)) && (
                            <div className="flex flex-col gap-1">
                              <Label
                                htmlFor={`choose-q-${n}`}
                                className="text-xs"
                              >
                                Choose a question
                              </Label>
                              <select
                                id={`choose-q-${n}`}
                                aria-label="Choose a question"
                                value={manual[n] ?? ""}
                                onChange={(e) =>
                                  setManual({ ...manual, [n]: e.target.value })
                                }
                                className="h-8 w-full rounded-md border border-input bg-card px-2 text-xs text-foreground"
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
                            </div>
                          )}
                        </div>
                      );
                    }

                    const deleted = s.deleted.includes(question.itemId);
                    const item = items(restoreItem(s, question.itemId)).find(
                      (i) => i.id === question.itemId,
                    )!;
                    const accepted = approvedReply(s, question, reply);

                    return (
                      <article className="flex flex-col gap-2 py-3.5" key={n}>
                        <div className="text-sm font-semibold text-foreground">
                          <span className="mr-1.5 font-mono text-xs text-brand">
                            {raw}
                          </span>
                          {question.text}
                        </div>
                        <p className="text-sm text-foreground/90">
                          {reply.optionId && reply.optionId + ". "}
                          {clientAnswer(reply.answer)}
                        </p>

                        {deleted ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="text-xs text-muted-foreground">
                              This item was deleted.
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() =>
                                update(
                                  restoreItem(s, item.id),
                                  "Item restored",
                                )
                              }
                            >
                              <RotateCcw data-icon="inline-start" />
                              Restore item
                            </Button>
                          </div>
                        ) : accepted ? (
                          <div>
                            <Badge
                              variant="verified"
                              tabIndex={-1}
                              ref={(node) => {
                                if (
                                  node &&
                                  document.activeElement === document.body
                                )
                                  node.focus();
                              }}
                            >
                              Approved
                            </Badge>
                          </div>
                        ) : (
                          <>
                            {item.value && (
                              <div className="rounded-md bg-muted/50 p-2.5 text-xs text-muted-foreground">
                                <div>
                                  Current: {valueOf(item)}{" "}
                                  {item.label === "decision" &&
                                    "(Decided by you)"}
                                </div>
                                {evidenceLines(item).map((line, i) => (
                                  <blockquote
                                    key={i}
                                    className="mt-1.5 border-l-2 border-border pl-2"
                                  >
                                    {line}
                                  </blockquote>
                                ))}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <Button
                                type="button"
                                variant="brand"
                                size="xs"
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
                                <Check data-icon="inline-start" />
                                {item.value ? "Use reply" : "Approve answer"}
                              </Button>
                              {item.value && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  onClick={() => {
                                    setManual({});
                                    setText(
                                      matches
                                        .filter((_, i) => i !== n)
                                        .map((m) => m.raw)
                                        .join(", "),
                                    );
                                    document
                                      .querySelector("textarea")
                                      ?.focus();
                                  }}
                                >
                                  Keep current
                                </Button>
                              )}
                            </div>
                          </>
                        )}
                      </article>
                    );
                  },
                )}
              </div>
            )}

            {history.length > 0 && (
              <>
                <Separator />
                <div className="flex flex-col gap-2.5">
                  <h3 className="text-sm font-semibold text-foreground">
                    What changed
                  </h3>
                  <div className="flex flex-col divide-y divide-border">
                    {history.map(
                      ({ question, reply, previous, round: r }, n) => (
                        <div className="py-2.5 text-xs" key={n}>
                          <div className="font-semibold text-foreground">
                            {r ? "Round " + r : "Before copying"}:{" "}
                            {question.text}
                          </div>
                          <p className="mt-1 text-foreground/85">
                            {previous} → {clientAnswer(reply.answer)}
                          </p>
                          <p className="mt-0.5 text-muted-foreground">
                            Reply: “{reply.replyQuote}”
                          </p>
                        </div>
                      ),
                    )}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
