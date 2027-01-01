import { items, status, type State } from "./state";
export function lines(s: State) {
  const dismissed = new Set(s.dismissed);
  const hidden = new Set(
    s.review.vague.flatMap(({ quote }, n) =>
      dismissed.has(n) ? [quote.start + ":" + quote.end] : [],
    ),
  );
  const marks = items(s).flatMap((i) =>
    i.quotes
      .filter(
        (q) => i.label === "confirmed" || !hidden.has(q.start + ":" + q.end),
      )
      .map((q) => ({
        ...q,
        id: i.id,
        solid: status(s, i).approved,
        vague: -1,
      })),
  );
  s.review.vague.forEach(({ quote, itemId }, n) => {
    if (!dismissed.has(n))
      marks.push({ ...quote, id: itemId ?? "", solid: false, vague: n });
  });
  const spans = [...s.review.spans].sort((a, b) => a.start - b.start);
  const bySpan = Map.groupBy(marks, (q) => q.spanId);
  let offset = 0;
  return [...spans, null].map((span) => {
    // A line starts at its speaker name, not at the line break before it.
    const before = span ? s.review.text.slice(offset, span.start) : "";
    const start = offset + before.length - before.trimStart().length;
    const end = span?.end ?? s.review.text.length;
    offset = end;
    const ranges = span ? (bySpan.get(span.id) ?? []) : [];
    const cuts = [
      ...new Set([start, end, ...ranges.flatMap((q) => [q.start, q.end])]),
    ].sort((a, b) => a - b);
    return {
      span,
      parts: cuts.slice(1).map((to, n) => {
        const from = cuts[n];
        const active = ranges.filter((q) => q.start <= from && q.end >= to);
        return {
          text: s.review.text.slice(from, to),
          vague: active.find((mark) => mark.vague >= 0)?.vague ?? -1,
          ids: active.map((q) => q.id),
          solid: active.some((q) => q.solid),
        };
      }),
    };
  });
}
