import type { Span } from "./contract";

const stamp =
  /^(?:\[\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\]\s*|\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\s+-\s*)/iu;
const name = /^([\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} ._'’+-]{0,48}):\s*/u;
const client = /^(client|customer|buyer|ग्राहक)$/iu;
const builder = /^(me|you|builder|freelancer|developer|designer|मैं)$/iu;
const unknown = /^(?:unknown(?: sender)?|anonymous|deleted user|system)$/iu;
const heading =
  /^(?:target|format|output|tone|size|dimensions?|channel|platform|summary|background|context|details?|description|purpose|theme|tagline|title|event|venue|topic|task|project name|client name|quantity|usage|printing?|duration|length|music|inspiration|must haves?|nice to haves?|exclusions?|priority|status|important|example|links?|budget|deadline|timeline|launch|delivery|pages?|sections?|features?|scope|subject|re|from|to|cc|style|colou?rs?|content|goals?|objective|overview|about|domain|hosting|project|business|company|brand|audience|services?|references?|languages?|design|notes?|ps|price|cost|time|date|requirements?|deliverables?|(?:we |i )?needs?|(?:we |i )?wants?|payment|logo|website|site|app|location|address|phone|email|contact|thanks|regards|https?)$/i;
const bullet = /^(?:[•▪●*–—-]|\d+[.)])\s+/;
const token =
  /(?:https?:\/\/|www\.)[^\s]+|(?:\b[\w-]+\.)+[a-z]{2,}(?:\/[^\s]*)?|\b(?:rs|mr|mrs|dr|ms|etc|vs|no|approx|e\.g|i\.e|a\.m|p\.m)\.|\d+\.\d+|[.?!।]+[”"’')\]]*/giu;

export function split(text: string) {
  const spans: Span[] = [];
  const speakers = new Map<string, string>();
  let speaker = "";
  let offset = 0;
  // Two distinct prefixes can delimit a conversation even with unlabelled
  // continuation lines. An email heading alone is insufficient.
  const lines = text.split(/\r\n|\n|\r/);
  const prefixes = new Set<string>();
  for (const line of lines) {
    const part = line.trimStart();
    const found = part.replace(stamp, "").match(name)?.[1].trim();
    if (found && (stamp.test(part) || !heading.test(found)))
      prefixes.add(found);
  }
  // An email with a subject line uses "Name:" as a heading, unless a name
  // repeats the way people do in a chat.
  if (
    /^\s*(?:subject|विषय)\s*:/imu.test(text) &&
    !lines.some((line) => stamp.test(line.trimStart())) &&
    [...prefixes].every(
      (p) =>
        lines.filter((line) => line.trimStart().match(name)?.[1].trim() === p)
          .length === 1,
    )
  )
    prefixes.clear();
  for (const line of lines) {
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
        client.test(prefix[1].trim()) ||
        builder.test(prefix[1].trim()) ||
        (prefixes.size >= 2 && !heading.test(prefix[1].trim())))
    ) {
      speaker = unknown.test(prefix[1].trim()) ? "?" : prefix[1].trim();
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
  const ambiguous = !explicit && names.length >= 2;
  function identify(answer?: string) {
    const selected = answer && names.includes(answer) ? answer : undefined;
    for (const span of spans) {
      const who = speakers.get(span.id)!;
      const safe = selected
        ? who === selected
        : client.test(who) ||
          (!explicit &&
            !ambiguous &&
            who !== "?" &&
            !builder.test(who) &&
            (who ? names.length === 1 : !hasBuilder && names.length === 0));
      span.speaker = safe ? "client" : "builder";
    }
  }
  identify();
  return { spans, speakers, names, ambiguous, identify };
}

/** Names in a chat, for asking "Who is the client?" before a review. Empty when there is nothing to ask. */
export function speakers(text: string) {
  const { names, ambiguous } = split(text);
  return ambiguous ? names : [];
}
