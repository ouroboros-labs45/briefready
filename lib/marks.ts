import { items, status, type State } from "./state";
export function lines(s: State) {
  const marks = items(s).flatMap((i) =>
    i.quotes
      .filter(
        (q) =>
          i.label === "confirmed" ||
          !s.review.vague.some(
            (v, n) =>
              s.dismissed.includes(n) &&
              v.quote.start === q.start &&
              v.quote.end === q.end,
          ),
      )
      .map((q) => ({ ...q, id: i.id, solid: status(s, i).approved })),
  );
  s.review.vague.forEach(({ quote, itemId }, n) => {
    if (!s.dismissed.includes(n))
      marks.push({ ...quote, id: itemId ?? "", solid: false });
  });
  const spans = [...s.review.spans].sort((a, b) => a.start - b.start);
  const bySpan = Map.groupBy(marks, (q) => q.spanId);
  let offset = 0;
  return [...spans, null].map((span) => {
    const start =
      span && !s.review.text.slice(offset, span.start).trim()
        ? span.start
        : offset;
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
          vague: s.review.vague.findIndex(
            ({ quote }, n) =>
              !s.dismissed.includes(n) &&
              quote.spanId === span?.id &&
              quote.start <= from &&
              quote.end >= to,
          ),
          ids: active.map((q) => q.id),
          solid: active.some((q) => q.solid),
        };
      }),
    };
  });
}
