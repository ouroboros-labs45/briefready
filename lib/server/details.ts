const numbers: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  ek: 1,
  do: 2,
  teen: 3,
  tin: 3,
  char: 4,
  chaar: 4,
  paanch: 5,
  panch: 5,
  chhe: 6,
  che: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  dus: 10,
  gyarah: 11,
  barah: 12,
  pandrah: 15,
  bees: 20,
  pachaas: 50,
  dhai: 2.5,
  dedh: 1.5,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पाँच: 5,
  पांच: 5,
  छह: 6,
  सात: 7,
  आठ: 8,
  नौ: 9,
  दस: 10,
  पंद्रह: 15,
  पन्द्रह: 15,
  बीस: 20,
  पचास: 50,
  ढाई: 2.5,
  डेढ़: 1.5,
};
const fractions: Record<string, number> = {
  paune: -0.25,
  paunay: -0.25,
  पौने: -0.25,
  sava: 0.25,
  sawa: 0.25,
  सवा: 0.25,
  saadhe: 0.5,
  sadhe: 0.5,
  साढ़े: 0.5,
  साढे: 0.5,
};
const scale: Record<string, number> = {
  hundred: 100,
  sau: 100,
  सौ: 100,
  thousand: 1000,
  hazaar: 1000,
  hazar: 1000,
  हजार: 1000,
  हज़ार: 1000,
  lakh: 100000,
  lakhs: 100000,
  लाख: 100000,
  crore: 10000000,
  crores: 10000000,
  करोड़: 10000000,
  million: 1000000,
};
const literal =
  /https?:\/\/[^\s]+|(?:\b[\w-]+\.)+[a-z]{2,}(?:\/[^\s]*)?|[\p{Sc}]|\b(?:INR|USD|PKR|EUR|GBP|AED|BDT|NPR|Rs|rupees?|dollars?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|today|tomorrow|yesterday)\b/giu;
const tokens = /\p{N}+(?:[.,:/-]\p{N}+)*|[\p{L}\p{M}]+/gu;
// Proper nouns are a heuristic. Check unfamiliar capitalised words and
// the object of common naming phrases, including lowercase names.
const common = new Set(
  (
    "the a an no it this they client website site project build create use include provide design deliver deadline budget " +
    "pages features content logo payment online must needs requires work mobile will supply send for with from by to at on " +
    "and or of is be not without only if shop page menu checkout payments photo photos text copy form contact submit review " +
    "approval approved launch final file files brand business company studio builder freelancer designer developer customer " +
    "team owner user visitors responsible provided requested required available excluded exclude add make need wants should " +
    "can has have their our your logos assets images web app event campus tool registration booking bookings accepted accept " +
    "before after until instead except as first second fixed date number amount price deliverable deliverables service services " +
    "including support around about all each are do does more less than any name named called using through via built take " +
    "takes such that order orders ordering contains contain display displays show shows offers new existing home homepage " +
    "gallery store product products list items option options section sections input output designs develop feature functionality " +
    "responsibility asset editing editor target audience people language languages in provides supplied supplies sending sent " +
    "done completion time request requester want asking asks"
  ).split(" "),
);

export function quantities(text: string) {
  const result = new Set<string>();
  let current: number | undefined;
  let total = 0;
  let fraction = 0;
  function flush() {
    if (current !== undefined || total || fraction)
      result.add(String(total + (current ?? (fraction ? 1 + fraction : 0))));
    current = undefined;
    total = 0;
    fraction = 0;
  }
  text = text.replace(/(\d)\s*k\b/gi, "$1 thousand");
  for (const match of text.matchAll(tokens)) {
    const word = match[0]
      .toLowerCase()
      .replace(/[०-९]/gu, (c) => String(c.charCodeAt(0) - 0x966));
    // In "do not" the English auxiliary is not the Hindi number two.
    const auxiliary =
      word === "do" &&
      /^\s+(?:not|you|we|they|it)\b/i.test(text.slice(match.index + 2));
    const amount =
      !auxiliary && Object.hasOwn(numbers, word)
        ? numbers[word]
        : Number(word.replaceAll(",", ""));
    if (Object.hasOwn(fractions, word)) {
      flush();
      fraction = fractions[word];
    } else if (Object.hasOwn(scale, word)) {
      const value = (current ?? 1 + fraction) * scale[word];
      fraction = 0;
      if (scale[word] === 100) current = value;
      else {
        total += value;
        current = undefined;
      }
    } else if (Number.isFinite(amount)) {
      if (
        current !== undefined &&
        !(current >= 20 && current % 10 === 0 && amount < 10)
      )
        flush();
      current = (current ?? 0) + amount + fraction;
      fraction = 0;
    } else {
      flush();
      if (/^\d/u.test(word)) result.add(word);
    }
  }
  flush();
  return result;
}

/** Amounts by unit, such as page → 5. */
export function quantityOf(text: string) {
  const result = new Map<string, string>();
  for (const match of text.matchAll(
    /(?<![\p{L}\p{M}\p{N}])([\p{L}\p{M}\p{N}]+)[ -]+([\p{L}\p{M}]{3,})/gu,
  )) {
    const amount = [...quantities(match[1])][0];
    const unit = match[2].toLowerCase().replace(/s$/, "");
    if (amount && !Object.hasOwn(scale, match[2].toLowerCase()))
      result.set(unit, amount);
  }
  return result;
}

// "₹8,000", "Rs. 8,000" and "INR 8,000" name the same money.
const money = (text: string) =>
  text
    .replace(/₹|\brs\b\.?|\brupees?\b|रुपये|रुपए|\bINR\b/giu, " inr ")
    .replace(/\$|\bUSD\b|\bdollars?\b/giu, " usd ");
/** Hindi and Hinglish words that show the quote is not plain English. */
export const translated =
  /\p{Script=Devanagari}|\b(?:chahiye|chaiye|hai|hain|ke|ka|ki|ko|se|karna|karo|kar|wala|liye|mein|sakein?|sake|hoga|aur|bhi|main|mera|meri)\b/iu;

export function detailsMatch(claimed: string, quoted: string) {
  // "Four doctors each with a page" says "one page per doctor".
  const shared =
    /\b(?:each|every|per|har)\b|(?<![\p{L}\p{M}])हर(?![\p{L}\p{M}])/iu;
  const claim = money(
    shared.test(quoted)
      ? claimed.replace(
          /\bone\b(?= (?:[a-z]+ )?(?:per|for each|for every)\b)/gi,
          "a",
        )
      : claimed,
  );
  const quote = money(quoted).replace(/\binsta\b/gi, "Instagram");
  // A spelled-out rupee amount may paraphrase an unmarked Indian scale.
  // Currency symbols, codes and other named currencies require literal evidence.
  const rupees =
    /\brupees?\b/i.test(claimed) &&
    !/\b(?:inr|rs)\b|₹/iu.test(claimed) &&
    /\b(?:lakhs?|crores?|hazaa?r)\b|लाख|करोड़|हज़ार|हजार/iu.test(quoted) &&
    !/\p{Sc}|\b(?:[A-Z]{3}|dollars?|pounds?|euros?|dirhams?|yen|yuan|taka|rupees?|inr|usd|pkr|aed|gbp|eur|npr|bdt)\b/u.test(
      quote,
    );
  const source = quote.toLowerCase();
  const english = !translated.test(quoted);
  const values = quantities(quote);
  for (const amount of quantities(claim)) if (!values.has(amount)) return false;
  for (const match of claim.matchAll(literal)) {
    const value = match[0].toLowerCase();
    if (value === "inr" && rupees) continue;
    const at = source.indexOf(value);
    if (
      at < 0 ||
      /[\p{L}\p{N}]/u.test(source[at - 1] ?? "") ||
      /[\p{L}\p{N}]/u.test(source[at + value.length] ?? "")
    )
      return false;
    if (
      value.includes(".") &&
      /[./?#\w-]/.test(source[at + value.length] ?? "")
    )
      return false;
  }
  const words = new Set(source.match(tokens));
  // "Approving" rests on "approve".
  const sameStem = (word: string) =>
    word.length > 5 && [...words].some((w) => w.startsWith(word.slice(0, 5)));
  for (const match of claim.matchAll(/[\p{L}\p{M}]{2,}/gu)) {
    const value = match[0].toLowerCase();
    if (
      match.index === 0 ||
      common.has(value) ||
      words.has(value) ||
      Object.hasOwn(numbers, value) ||
      Object.hasOwn(fractions, value) ||
      Object.hasOwn(scale, value)
    )
      continue;
    if (
      /^\p{Lu}/u.test(match[0]) ||
      (english &&
        !sameStem(value) &&
        /\b(?:for|by|from|named|called)\s+$/i.test(claim.slice(0, match.index)))
    )
      return false;
  }
  return true;
}
