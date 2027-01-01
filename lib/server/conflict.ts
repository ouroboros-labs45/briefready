import type { Review, Quote } from "../contract";
import { quantities, translated } from "./details";
import { negative } from "./qualifiers";
import { isDisputed, type Decisions } from "./rank";
import { fixedDate } from "./dates";

const uncertain =
  /\b(?:maybe|perhaps|possibly|probably|might|could be|may be|might be|unsure|thinking|considering|consider|exploring|potentially|tentative|depending on|whether|shayad|if|unless|provided that|subject to|also|extra|additional|as well|too|bhi|optional|or|ya|like|similar|reference|inspired|example|same as|existing|current|already|old|instead|dropped|cancelled|scrapped|later|eventually|next year|(?:phase|stage|version)\s*[-:]?\s*(?:2|two|ii)|second phase|next phase|next month|next quarter|someday|afterwards|later on|future|baad\s+me(?:in)?|pehle|socha)\b|शायद|अगर|यदि|भी|बाद में|पहले|अगले साल/iu;
const otherWork =
  /\b(?:logo|poster|banner|flyer|landing page|contact form|gallery|posts?|screenshots?|app launch|app icon|app design|app store|app screenshots?|(?:our|my|their|your) (?:mobile |web )?app|(?:mobile |web )?app (?:we have|we use|already|users|screens|icon|logo|launch|store|marketing|promo|design|demo|prototype|mockup|wireframe|banner|poster|landing page)|the app we have|prototype|wireframes?|mockups?|app ka logo|app ke liye|app ki|for (?:our|my|the|an?) (?:mobile |web )?app|update|redesign|maintain)\b|लोगो|पोस्टर/iu;
const product =
  "(?:[A-Z][\\p{L}\\p{N}]+|uber|ola|rapido|zomato|swiggy|blinkit|zepto|dunzo|amazon|flipkart|myntra|meesho|olx|airbnb|oyo|netflix|youtube|instagram|whatsapp|facebook|linkedin|urban company)";
// "An app like Uber" asks for that kind of app. "Something like an app" does not.
const modelled = new RegExp(
  `\\b([Aa]pp(?:lication)?|[Mm]arketplace|[Pp]latform)\\s+(?:just |exactly )?(?:like|similar to)\\s+${product}(?![\\p{L}\\p{N}])`,
  "gu",
);
const modelledHindi = new RegExp(
  `(?<![\\p{L}\\p{N}])${product}\\s+(?:jais[aei]|जैस[ाेी])\\s+(?:ek\\s+|एक\\s+)?(app(?:lication)?|marketplace|platform|ऐप)(?![\\p{L}\\p{M}])`,
  "gu",
);
// "A Swiggy-like app" and "a Swiggy-style app" mean the same.
const modelledShort = new RegExp(
  `(?<![\\p{L}\\p{N}])${product}[- ](?:like|style|type)\\s+(?:mobile\\s+)?(app(?:lication)?|marketplace|platform)(?![\\p{L}\\p{M}])`,
  "gu",
);
/** Put the requested kind of product in place of the comparison. */
const plain = (text: string) =>
  text
    .replace(modelled, "mobile $1")
    .replace(modelledHindi, "mobile $1")
    .replace(modelledShort, "mobile $1");

// "We run a delivery app" says what they have, not what they need.
const thingName =
  "(?:app(?:lication)?|marketplace|store|shop|platform|portal|dashboard|software|system|game)s?";
const owned = new RegExp(
  `\\b(?:run|runs|have|has|own|owns|built|made|operate|operates|launched|manage|manages)\\s+(?:(?!(?:to|need|needs|want|wants|and|idea|plan)\\b)[\\p{L}\\p{N}-]+\\s+){0,4}?${thingName}\\b|\\b${thingName}\\s+(?:hai|is live|is running|chal rah[ai])\\b`,
  "iu",
);

// Big work, and what the client's sentence must also say for it to be big.
// An online store or a dashboard alone can be small.
const big: [RegExp, RegExp?][] = [
  [
    /\b(?:mobile|web|android|ios|iphone)\s+app(?:lication)?s?\b|(?:मोबाइल|वेब) ऐप/iu,
  ],
  [/\bmarketplace\b|मार्केटप्लेस/iu],
  [
    /\b(?:booking|delivery) (?:platform|app)\b|(?:बुकिंग|डिलीवरी) (?:प्लेटफॉर्म|ऐप)/iu,
  ],
  [
    /\bapp(?:lication)?\b/iu,
    /\b(?:booking|delivery|log[- ]?ins?|sign[- ]?ins?|payments?|gps|live tracking|drivers?|riders?|ios|android)\b/iu,
  ],
  [/\bmobile platform\b/iu],
  [
    /\b(?:online (?:store|shop)|e-?commerce)\b/iu,
    /\b(?:payments?|checkout|pay|upi|razorpay|stripe)\b/iu,
  ],
  [
    /\b(?:portal|dashboard|crm|erp|software|(?:management )?system)\b/iu,
    /\b(?:log[- ]?ins?|sign[- ]?ins?|roles?|authentication)\b/iu,
  ],
  [
    /\b(?:full|complete|entire|full[- ]fledged) (?:video |mobile |web |computer )?game\b|पूरा गेम/iu,
  ],
];
const thing =
  /\b(?:app|application|marketplace|store|shop|platform|portal|dashboard|crm|erp|software|system|game|videos?|reels?|animations?|illustrations?)\b|ऐप|मार्केटप्लेस|वीडियो|रील|गेम/iu;

function count(text: string) {
  const match = text.match(
    /([\p{L}\p{M}\p{N},]+(?:[- ]\w+)?)\s+(videos?|reels?|animations?|illustrations?|product pages?|वीडियो|रील|एनिमेशन|इलस्ट्रेशन|प्रोडक्ट पेज)(?![\p{L}\p{M}])/iu,
  );
  return !!match && Number([...quantities(match[1])].at(-1)) >= 20;
}

function large(claim: string, quote: string, sentence: string) {
  return (
    big.some(
      ([name, need]) =>
        name.test(claim) && name.test(quote) && (!need || need.test(sentence)),
    ) ||
    (count(claim) && count(quote))
  );
}

const partial =
  /\b(?:first|initial|drafts?|mockups?|quotes?|quotation|calls?|meetings?|logos?|posters?|content|photos?|images?|assets?|samples?|prototypes?|designs?|demo|preview|proposal|estimate|feedback|approval|hosting|domain|advance|deposit|balance|instal+l?ments?|monthly|weekly|daily|yearly|each|per|every|a month|a week|a day|trial|open|shipping|delivery time|delivery in|delivery within|delivery takes|renewal|maintenance|subscription|rent|salary|ads?|marketing|tax|upfront|retainer|milestone|start|begin|discuss|kickoff|invoice|refunds?|orders?|customers?|users?|availability|reply|review|har|mahine|mahina|bhej(?:na|unga|enge)?|shuru)\b|\/\s*(?:mo(?:nth)?|day|week|reel|video|page|hour)\b|प्रति|महीने|अग्रिम|भेज/iu;

// A weekday alone is at most seven days away. With a date it may not be.
const weekday =
  /\b(?:by|before|until|till|this|deadline(?: is|:)?)\s+(?:this\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\s+(?:tak|se pehle)\b|(?:सोम|मंगल|बुध|गुरु|शुक्र|शनि|रवि)वार\s+(?:तक|से पहले)/iu;
const month = "(?:jan|feb|mar|apr|may|june?|july?|aug|sep|oct|nov|dec)[a-z]*";
const farDay = new RegExp(
  `^(?:\\s*,)?\\s*(?:the\\s+)?(?:\\d|${month}\\b|(?:next|after|following|in|of|week)\\b)`,
  "iu",
);
const calendar = new RegExp(
  `\\d(?:st|nd|rd|th)?\\s+(?:of\\s+)?${month}\\b|\\b${month}\\s+\\d|\\d[/-]\\d`,
  "iu",
);

function shortTime(text: string) {
  const due = text.match(weekday);
  if (
    due &&
    !calendar.test(text) &&
    !farDay.test(text.slice(due.index! + due[0].length))
  )
    return due[0].replace(/^deadline(?: is|:)?\s+/i, "");
  const day = text.match(
    /\b(?:today|tonight|(?:day after )?tomorrow|this weekend|(?:kal|parso|parson) tak)\b|आज(?: रात| तक)?|(?:कल|परसों|परसो) तक/iu,
  );
  if (day) return day[0];
  const period = text.match(
    /\b(?:(?:in|within|under|next|only|just) )?([\p{L}\p{M}\p{N}]+)\s*(hours?|hrs?|days?|weeks?|din|hafte?|ghante?|दिन|हफ्ते|सप्ताह|घंटे)(?:\s+(?:mein|me|tak|में|तक))?(?![\p{L}\p{M}])/iu,
  );
  if (!period) return;
  const value =
    period[1].toLowerCase() === "a" ? 1 : Number([...quantities(period[1])][0]);
  const unit = period[2];
  const max = /week|haft|हफ्ते|सप्ताह/i.test(unit)
    ? 1
    : /hour|hr|ghant|घंटे/i.test(unit)
      ? 168
      : 7;
  if (value > 0 && value <= max) return period[0];
}

function smallBudget(text: string, sentence: string) {
  if (
    /[\p{Sc}]/u.test(sentence.replaceAll("₹", "")) ||
    /\b(?:usd|dollars?|eur|euros?|gbp|pounds?|aed|pkr|bdt|npr|cad|aud|yen|dirhams?|taka|dhs|nepali|pakistani)\b/i.test(
      sentence,
    )
  )
    return;
  if (
    !translated.test(sentence) &&
    !/₹|\b(?:rs|inr|rupees?|haza{1,2}r|lakhs?|rupaye|rupay)\b|\b(?:hamara|apna|tak|sirf|karoge|paise|bas|itna|ho jayega)\b/iu.test(
      sentence,
    )
  )
    return;
  const amount = text.match(
    /(?:₹\s*|\b(?:rs\.?|inr|rupees?)\s*)?(?:[\p{N}]+(?:,\d{2,3})*(?:\.\d+)?|[\p{L}\p{M}]+(?=\s+(?:haza{1,2}r|thousand|lakhs?|हजार|हज़ार|लाख)))(?:\s*(?:k\b|haza{1,2}r\b|thousand\b|lakhs?\b|हजार|हज़ार|लाख))?(?:\s*(?:rupees?\b|rs\b|inr\b|रुपये))?/iu,
  );
  if (!amount) return;
  const values = quantities(sentence);
  const value = Number([...quantities(amount[0])][0]);
  if (
    values.size === 1 &&
    values.has(String(value)) &&
    value > 0 &&
    value < 15000
  )
    return amount[0];
}

export function conflict(review: Review, keys: Decisions) {
  const sentences = new Map(
    review.spans.map((s) => [s.id, review.text.slice(s.start, s.end)]),
  );
  const clear = (q: Quote) => {
    const sentence = plain(sentences.get(q.spanId)!);
    return !negative.test(sentence) && !uncertain.test(sentence);
  };
  let work: Quote | undefined;
  for (const item of review.items) {
    const claim = plain(item.claim ?? "");
    if (
      !claim ||
      item.section === "responsibilities" ||
      ["exclusions", "deadline", "budget"].includes(keys.get(item.id) ?? "") ||
      negative.test(claim) ||
      uncertain.test(claim) ||
      otherWork.test(claim) ||
      owned.test(claim)
    )
      continue;
    work = item.quotes.find(
      (q) =>
        clear(q) &&
        !otherWork.test(sentences.get(q.spanId)!) &&
        !owned.test(sentences.get(q.spanId)!) &&
        large(claim, plain(q.text), plain(sentences.get(q.spanId)!)),
    );
    if (work) break;
  }
  if (!work) return;
  // "No app" anywhere means the work is in doubt, so stay quiet.
  const said = review.spans
    .filter((s) => s.speaker === "client")
    .map((s) => sentences.get(s.id)!);
  if (said.some((s) => negative.test(s) && thing.test(s))) return;

  for (const key of ["deadline", "budget"]) {
    if (review.items.some((i) => keys.get(i.id) === key && isDisputed(i)))
      continue;
    // A later date or a bigger amount also stated makes the small one partial.
    const stated = review.items
      .filter((i) => keys.get(i.id) === key)
      .flatMap((i) => i.quotes.map((q) => q.text));
    if (
      stated.some((text) =>
        key === "deadline"
          ? fixedDate.test(text) && !shortTime(text)
          : [...quantities(text)].some((n) => Number(n) >= 15000),
      )
    )
      continue;
    for (const item of review.items) {
      if (keys.get(item.id) !== key) continue;
      for (const limit of item.quotes) {
        const sentence = sentences.get(limit.spanId)!;
        if (!clear(limit) || partial.test(sentence)) continue;
        const words =
          key === "deadline"
            ? shortTime(limit.text)
            : smallBudget(limit.text, sentence);
        if (!words) continue;
        review.items.push({
          id: "conflict",
          section: "constraints",
          topic: "Work and " + key,
          label: "unclear",
          claim: null,
          support: "unchecked",
          readings: null,
          quotes: work.text === limit.text ? [work] : [work, limit],
        });
        review.questions.unshift({
          id: "q1",
          itemId: "conflict",
          text: `“${words}” looks tight for all of this. What should we do?`,
          why: "Agree on the scope and limits before committing to the work.",
          options: [
            { id: "A", text: "Start with a smaller first version" },
            {
              id: "B",
              text: key === "deadline" ? "Move the date" : "Raise the budget",
            },
            { id: "C", text: "Something else / not sure" },
          ],
        });
        review.questions.length = Math.min(5, review.questions.length);
        review.questions.forEach((q, i) => {
          q.id = "q" + (i + 1);
        });
        return;
      }
    }
  }
}
