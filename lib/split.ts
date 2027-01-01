import type { Span } from "./contract";
import { joints } from "./run-on";

export const stamp =
  /^(?:\[\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\]\s*|\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\s+-\s*)/iu;
const name = /^([\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} ._'’+-]{0,48}):\s*/u;
const client = /^(client|customer|buyer|ग्राहक)$/iu;
const builder = /^(me|you|builder|freelancer|developer|designer|मैं)$/iu;
const unknown = /^(?:unknown(?: sender)?|anonymous|deleted user|system)$/iu;
const heading =
  /^(?:target|format|output|tone|size|dimensions?|channel|platform|summary|background|context|details?|description|purpose|theme|tagline|title|event|venue|topic|task|project name|client name|quantity|usage|printing?|duration|length|music|inspiration|must haves?|nice to haves?|exclusions?|priority|status|important|example|links?|budget|deadline|timeline|launch|delivery|pages?|sections?|features?|scope|subject|re|from|to|cc|style|colou?rs?|content|goals?|objective|overview|about|domain|hosting|project|business|company|brand|audience|services?|references?|languages?|design|notes?|ps|price|cost|time|date|requirements?|deliverables?|(?:we |i )?needs?|(?:we |i )?wants?|payment|logo|website|site|app|location|address|phone|email|contact|thanks|regards|https?)$/i;
const bullet = /^(?:[•▪●*–—-]|\d+[.)])\s+/;
const token =
  /(?:https?:\/\/|www\.)[^\s]+|(?:\b[\w-]+\.)+[a-z]{2,}(?:\/[^\s]*)?|\b(?:rs|mr|mrs|dr|ms|etc|vs|no|approx|e\.g|i\.e|a\.m|p\.m)\.|(?<!\d)\d+\.\d+|[.?!।]+[”"’')\]]*/giu;

export function split(text: string) {
  const spans: Span[] = [];
  const speakers = new Map<string, string>();
  let speaker = "";
  let offset = 0;
  // Two distinct prefixes can delimit a conversation even with unlabelled
  // continuation lines. An email heading alone is insufficient.
  const lines = text.split(/\r\n|\n|\r/);
  // Filter before counting names. A forwarded sender must never take over
  // the speaker of the client's next continuation line.
  const ignored = new Set<number>();
  const quoted = new Set<number>();
  const content = lines.map((line) =>
    line
      .trimStart()
      .replace(/^(?:>\s*)+/u, "")
      .replace(/^forwarded (?:email|message) from [^:]+:\s*/i, ""),
  );
  const marker =
    /^[-_]*\s*(?:end of |end )?forwarded message\s*[-_:]*$|^\[(?:end of |end )?(?:forwarded|fwd)(?: message)?\]$/i;
  const close = /^\[end\]$/i;
  const intro =
    /^(?:from:|subject:|date:|to:|cc:|fyi|see below|please see below|forwarding|forwarded|here(?:'s| is)|for your information|sharing|from my|my (?:friend|client|cousin)|please check|see attached|note from|below|hi|hello|hey|thanks|regards|dear)\b/i;
  const work =
    /\b(?:need|want|make|build|design|create|send|deliver|include|add|please (?!see)|budget|deadline|pages?|site|website|poster|logo|edit|video|reels?|photos?|write|translate|cost|price|chahiye|bana|karna|redone)\b|चाहिए|बना|करना|वेबसाइट|लोगो/iu;
  let forwarded = false;
  for (const [index, line] of lines.entries()) {
    const value = content[index].trim();
    if (/^\s*>/.test(line)) {
      quoted.add(index);
    } else if (marker.test(value) || (forwarded && close.test(value))) {
      forwarded = !forwarded;
      ignored.add(index);
    } else if (/^On .+ wrote:\s*$/i.test(value)) {
      ignored.add(index);
      forwarded = !/^\s*>/.test(lines[index + 1] ?? "");
    } else if (
      forwarded &&
      /^(?:from|to|subject|date|cc|sent|reply-to):/i.test(value)
    ) {
      ignored.add(index);
    } else if (forwarded || content[index] !== line.trimStart()) {
      quoted.add(index);
    }
  }
  const tail = content
    .map((line, index) => (line.trim() && !ignored.has(index) ? index : -1))
    .filter((i) => i >= 0);
  // An email address or phone number may follow the name in a signature.
  const contact = /^(?:[^\s@]+@[^\s@]+\.[^\s@]+|\+?[\d\s()-]{8,20})$/;
  let end = tail.length;
  while (end > 1 && contact.test(content[tail[end - 1]].trim())) end--;

  const signoff =
    /^(?:--|(?:best |kind |warm )?regards|(?:best|warm) wishes|(?:yours )?sincerely|cheers|(?:many )?thanks(?: and regards)?|धन्यवाद)[,.!]?$/iu;
  const nameOnly = /^\p{Lu}[\p{L}\p{M}.'’ -]*$/u;
  const signature = (value: string) => {
    const words = value.split(/\s+/);
    return words.length <= 3 && words.every((word) => nameOnly.test(word));
  };
  // A reply often signs off immediately above the quoted conversation.
  // Keep a standalone forward readable when there is no reply above it.
  const replyTail = tail.slice(0, end).filter((i) => !quoted.has(i));
  if (replyTail.some((i) => work.test(content[i]))) {
    const at = replyTail.findLastIndex((i) => signoff.test(content[i].trim()));
    const linesAfter = replyTail.slice(at + 1);
    if (
      at > 0 &&
      linesAfter.length <= 3 &&
      linesAfter.every((i) => signature(content[i].trim())) &&
      !linesAfter.some((i) =>
        /^(?:send|please|need|deliver|include|payment|budget|deadline|use|add)\b/i.test(
          content[i],
        ),
      )
    )
      for (const i of replyTail.slice(at)) ignored.add(i);
  }
  const last = tail[end - 1];
  if (last !== undefined) {
    const before = tail[end - 2];
    const value = content[last].trim();
    const comma = value.indexOf(",");
    if (
      signoff.test(value) ||
      (comma > 0 &&
        signoff.test(value.slice(0, comma)) &&
        signature(value.slice(comma + 1).trim()))
    ) {
      ignored.add(last);
    } else if (
      before !== undefined &&
      signoff.test(content[before].trim()) &&
      signature(value)
    ) {
      ignored.add(before);
      ignored.add(last);
    }
  }
  const outside = content.some(
    (line, index) =>
      !ignored.has(index) &&
      !quoted.has(index) &&
      line.trim() &&
      !/^(?:from|to|subject|date|cc|sent|reply-to):/i.test(line) &&
      (work.test(line) || !intro.test(line)),
  );
  if (outside) for (const index of quoted) ignored.add(index);
  const prefixes = new Set<string>();
  const own = content.filter((_, index) => !ignored.has(index));
  for (const line of own) {
    const part = line.trimStart();
    const found = part.replace(stamp, "").match(name)?.[1].trim();
    if (found && (stamp.test(part) || !heading.test(found)))
      prefixes.add(found);
  }
  // An email with a subject line uses "Name:" as a heading, unless a name
  // repeats the way people do in a chat.
  if (
    /^\s*(?:subject|विषय)\s*:/imu.test(own.join("\n")) &&
    !own.some((line) => stamp.test(line.trimStart())) &&
    [...prefixes].every(
      (p) =>
        own.filter((line) => line.trimStart().match(name)?.[1].trim() === p)
          .length === 1,
    )
  )
    prefixes.clear();
  for (const [index, line] of lines.entries()) {
    const start = offset;
    offset +=
      line.length + (text.startsWith("\r\n", offset + line.length) ? 2 : 1);
    let part = content[index];
    if (ignored.has(index)) continue;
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
      const left = base + end - raw.length;
      const cuts = value ? [0, ...joints(value), value.length] : [];
      for (const [n, from] of cuts.slice(0, -1).entries()) {
        const id = "S" + (spans.length + 1);
        spans.push({
          id,
          start: left + from,
          end: left + from + value.slice(from, cuts[n + 1]).trimEnd().length,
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
  // A header or sign-off alone is still visible, without becoming evidence.
  if (!spans.length && /[\p{L}\p{N}]/u.test(text)) {
    spans.push({ id: "S1", start: 0, end: text.length, speaker: "builder" });
    speakers.set("S1", "?");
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
