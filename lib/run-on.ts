// People often write one long message with no punctuation. Read as one
// sentence, a single doubt in it would leave every point open. Cut it only
// where a new statement clearly starts. When unsure, leave it whole.

const subject =
  "(?:i|we|it|they|he|she|there|people|users|customers|visitors|clients|students|patients|members|guests|(?:my|our|the)\\s+[a-z]+(?:\\s+[a-z]+)?)";
const verb =
  "(?:wants?|needs?|should|must|has|have|is|are|will|would|can|could|said|says|thinks?|dont|don['’]t)";
const spoken =
  "(?!(?:one|need|wait|problem|more|less|later|longer|idea|doubt|matter|worries|i|we|it|actually|sorry)\\b)";

// "... and people should be able to book", "... but we need a menu"
const joined = new RegExp(
  `\\s(?=(?:and|but|so|also|plus)\\s+(?:also\\s+)?(?:${subject}\\s+${verb}\\b|no\\s+${spoken}[a-z]))`,
  "giu",
);
// "... on whatsapp no payment stuff", "... it should have", "... budget is 20k"
const bare = new RegExp(
  `\\s(?=(?:no\\s+${spoken}[a-z]|it\\s+(?:should|must|has\\s+to|needs?\\s+to)\\b|(?:(?:my|our|the|total)\\s+)?(?:budget|deadline)\\s+(?:is|hai|around|max|\\d)|(?:(?:i|we)\\s+)?need\\s+it\\s+(?:by|before|ready|done)\\b))`,
  "giu",
);
// "and if the budget allows we would also like a video": a condition that
// comes first limits what follows it, not what came before.
const ownCondition =
  /\s(?=(?:and|but|also)\s+(?:also\s+)?if\s+(?:\S+\s+){1,7}?(?:then\s+)?(?:i|we)\s+(?:would|want|need|will|can|could|might|may|should)\b)/giu;
// After these, the next words still belong to the same statement.
const leading =
  /(?:^|\s)(?:and|but|so|also|plus|or|with|without|is|are|was|has|have|had|there|want|wants|need|needs|say|says|said|think|thinks|hope|sure|know|that|if|unless|when|because|as|while|where|which|who|what|how|than|until|till|before|after|of|for|in|on|by|to|the|my|our|a|an|i|we|you|they|absolutely|really|make|see|aur|lekin|par|agar)$/iu;
// Hindi and Hinglish put the verb last: "website chahiye | aur ..."
const verbLast =
  /(?<=(?:^|\s)(?:chahiye abhi|hai abhi|chahiye|chahie|chaiye|hai|hain|hoga|hogi|honge|denge|dena|dunga|dungi|doonga|sake|sakein|sakte|चाहिए|है|हैं|होगा|होगी|देंगे|दूंगा|दूंगी|दूँगा|दूँगी))\s(?=(?:aur|lekin|par|magar|and|but|और|लेकिन|पर|मगर|budget|deadline|बजट|डेडलाइन)\s)/giu;

// "but lets see" and "only if it is cheap" qualify what came before.
const trailing =
  /^(?:(?:and|but|so|also|plus|aur|lekin|par|magar|और|लेकिन|पर|मगर)\s+)?(?:(?:i|we|it)\s+)?(?:(?:will|can|should|could|would|am|are|is|abhi|sirf|only)\s+)?(?:see|decide|think|let['’]?s\s+see|not\s+sure|unsure|maybe|may|might|depends?|if|unless|agar|shayad|dekh\p{L}*|baad|later|अगर|यदि|शायद|देख\p{L}*|बाद)(?![\p{L}\p{M}])/iu;
// A condition, a doubt, an old plan or someone else's idea can reach past "and".
const open =
  /\b(?:if|unless|when|once|provided|depending|agar|maybe|perhaps|possibly|probably|might|thinking|considering|shayad|said|says|thinks?|feels?|suggest\w*|recommend\w*|told|asked|bol|bola|boli|keh|kaha|kehta|earlier|initially|originally|previously|at first|thought|pehle|socha)\b|अगर|यदि|शायद|पहले|सोचा|कहा|बोल/giu;
const closed =
  /\b(?:let['’]?s see|(?:will|ll) see|not sure|dekhte hai[n]?|dekhenge|dekh lenge)\b|देखते हैं|देखेंगे/giu;
const lastOf = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].at(-1)?.index ?? -1;

const count = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Offsets in the sentence where a new statement starts. Usually none. */
export function joints(sentence: string) {
  if (count(sentence) < 16 || /[,;?]/.test(sentence)) return [];
  const conditions = [...sentence.matchAll(ownCondition)].map((m) => m.index);
  const places = [
    ...[...sentence.matchAll(joined)].map((m) => m.index),
    ...[...sentence.matchAll(verbLast)].map((m) => m.index),
    ...conditions,
    ...[...sentence.matchAll(bare)]
      .map((m) => m.index)
      .filter((at) => !leading.test(sentence.slice(0, at))),
  ].sort((a, b) => a - b);
  const cuts: number[] = [];
  for (const at of new Set(places)) {
    const left = sentence.slice(cuts.at(-1) ?? 0, at);
    const right = sentence.slice(at + 1);
    if (
      count(left) < 3 ||
      count(right) < 3 ||
      (trailing.test(right) && !conditions.includes(at))
    )
      continue;
    const doubt = lastOf(left, open);
    if (doubt >= 0 && lastOf(left, closed) < doubt) continue;
    cuts.push(at + 1);
  }
  return cuts;
}
