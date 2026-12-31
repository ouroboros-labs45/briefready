import type { Span } from "../contract";

const stamp =
  /^(?:\[\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\]\s*|\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\s+-\s*)/iu;
const name = /^([\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} ._'’+-]{0,48}):\s*/u;
const client = /^(client|customer|buyer|ग्राहक)$/iu;
const builder = /^(me|you|builder|freelancer|developer|designer|मैं)$/iu;
const bullet = /^(?:[•▪●*–—-]|\d+[.)])\s+/;
const token =
  /(?:https?:\/\/|www\.)[^\s]+|(?:\b[\w-]+\.)+[a-z]{2,}(?:\/[^\s]*)?|\b(?:rs|mr|mrs|dr|ms|etc|vs|no|approx|e\.g|i\.e|a\.m|p\.m)\.|\d+\.\d+|[.?!।]+[”"’')\]]*/giu;

export function split(text: string) {
  const spans: Span[] = [];
  const speakers = new Map<string, string>();
  let speaker = "";
  let offset = 0;
  for (const line of text.split(/\r\n|\n|\r/)) {
    const start = offset;
    offset +=
      line.length + (text.startsWith("\r\n", offset + line.length) ? 2 : 1);
    let part = line.trimStart();
    const date = part.match(stamp);
    if (date) part = part.slice(date[0].length);
    const prefix = part.match(name);
    if (
      prefix &&
      (date ||
        !/^(budget|deadline|pages|features|scope|subject|re|from|to|style|content|goal|domain|hosting|project|reference|language|design|notes?|price|time|date|requirements?|payment|logo|website|https?)$/i.test(
          prefix[1],
        ))
    ) {
      speaker = prefix[1].trim();
      part = part.slice(prefix[0].length);
    } else if (date) speaker = "?";
    part = part.replace(bullet, "");
    const base = start + line.length - part.length;
    let cursor = 0;
    function add(end: number) {
      const raw = part.slice(cursor, end).trimStart();
      const value = raw.trimEnd();
      if (value) {
        const id = "S" + (spans.length + 1);
        const left = base + end - raw.length;
        spans.push({
          id,
          start: left,
          end: left + value.length,
          speaker: "builder",
        });
        speakers.set(id, speaker);
      }
      cursor = end;
    }
    for (const match of part.matchAll(token)) {
      const word = match[0];
      if (
        /^[.?!।]/u.test(word) ||
        (/[.?!।]$/u.test(word) &&
          !/^(?:rs|mr|mrs|dr|ms|vs|no|approx|e\.g|i\.e)\.$/i.test(word))
      ) {
        add(match.index + word.length);
      }
    }
    add(part.length);
  }
  const names = [...new Set(speakers.values())].filter(
    (n) => n && n !== "?" && !builder.test(n) && !client.test(n),
  );
  const explicit = [...speakers.values()].some((n) => client.test(n));
  const hasBuilder = [...speakers.values()].some((n) => builder.test(n));
  const ambiguous = !explicit && names.length === 2 && !hasBuilder;
  function identify(answer?: string) {
    const selected =
      ambiguous && answer && names.includes(answer) ? answer : undefined;
    for (const span of spans) {
      const who = speakers.get(span.id)!;
      const safe =
        client.test(who) ||
        who === selected ||
        (!explicit &&
          names.length <= 1 &&
          who !== "?" &&
          !builder.test(who) &&
          (!hasBuilder || !!who));
      span.speaker = safe ? "client" : "builder";
    }
  }
  identify();
  return { spans, speakers, names, ambiguous, identify };
}
