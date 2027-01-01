import type { Quote, Span } from "../contract";
import { quantities } from "./details";

export const negative =
  /\b(?:no(?!\s+problem\b)|not|[a-z]+n['’]t|dont|wont|do not|skip|avoid|leave out|without|except|instead of|nahi|nahin|nhi|nai|mat|bina|exclude[sd]?|never|cannot)\b|नहीं|नही|मत|बिना|रद्द|\b(?:cancel|drop|remove|scrap|omit)\s+(?:the |a |an |online )?(?:reels?|logos?|banners?|posters?|flyers?|videos?|websites?|shops?|stores?|checkout|gallery|blogs?|payments?|login|booking|chat|forms?|dashboard)\b(?!\s+(?:button|option|link|feature|from (?:the |a |an |my |our )?(?:photos?|images?|pictures?|videos?|footage|background|design|artwork)\b))|\b\w+\s+cancel\s+karo\b/iu;
/** "No, just a menu" says no to the line before. What follows is a yes. */
export const reply = (text: string) =>
  text.replace(
    /^\s*(?:no|nope|nahi|nahin|nhi|nai|na|नहीं|नही)\s*[,;.!–-]\s*/iu,
    "",
  );
// Another person's idea, passed on by the client, is not yet a request.
// "Our school wants a website" is one, so wanting alone does not count.
export const attributed =
  /\b(?:(?:my|our|the)\s+(?!client\b)(?:[a-z]+\s+){1,3}|(?:he|she|they|someone)\s+)(?:(?:thinks?|feels?|suggests?|suggested|recommends?|recommended|proposed)\s+(?:that\s+)?(?:we|i|it|adding|having|using|to|an?|the)\b|(?:says?|said|thinks?)\s+(?:that\s+)?(?:we|i|you)\s+(?:should|could)\b|(?:says?|said)\s+(?:to\s+)?(?:put|add|make|use|include|get|do|try|keep)\b|(?:says?|said|thinks?)\s+(?:that\s+)?(?:an?|the)\s+(?:[a-z]+\s+){1,3}(?:would|could|should|might)\b)|\bmer[aie]\s+(?:[a-z]+\s+){1,2}(?:bol|keh)\s+rah[aie]\s+(?:th[aie]|hai[n]?)\b|मेर[ाीे]\s+[\p{L}\p{M}]+\s+(?:बोल|कह)\s+रह[ाीे]\s+(?:है|था|थी|थे)/iu;
export const tentative =
  /\b(?:maybe|perhaps|possibly|probably|might|not sure|unsure|thinking (?:of|about)|let['’]?s see|we(?:['’]ll| will) see|dekhte hain?|dekhenge|sochenge|shayad|idk|depends?|undecided|(?:not|nothing(?: is)?) decided|pakka nahi)\b|शायद|पहले.*सोचा|पक्का नहीं|देखते हैं|देखेंगे|सोचेंगे/iu;
const abandoned =
  /\b(?:(?:was|were) (?:gonna|going to)|(?:earlier|initially|originally|at first|i|we) (?:i |we )?(?:had )?thought|pehle.{0,40}socha)\b/iu;
/** "First we thought of 5, but 2 are enough": only what follows "but" still stands. */
export function oldPlan(clause: string, claim = "") {
  if (!abandoned.test(clause)) return false;
  const turn = clause.search(/\b(?:but|now|instead|par|lekin|magar|ab)\b/iu);
  if (turn < 0 || clause.search(abandoned) > turn) return true;
  const before = clause.slice(0, turn).toLowerCase();
  const after = clause.slice(turn).toLowerCase();
  const was = quantities(before);
  const now = quantities(after);
  const amounts = [...quantities(claim)];
  return !(
    amounts.length > 0 && amounts.every((n) => now.has(n) && !was.has(n))
  );
}
// "My colleague will approve, not me" settles who approves.
const contrast = /,\s*not\s+([\p{L}\p{N} ]{1,24})[.!]?$/iu;
export const conditional =
  /\b(?:only if|unless|provided that|if|agar|subject to)\b|अगर|यदि/iu;

// A request to perform work can be phrased as a question. A proposed
// price, schedule or optional extra still needs an answer.
const request =
  /^(?:(?:hi|hey|hello|please)[,\s]+)*(?:[^?,]{1,80},\s*)?(?:(?:can|could|would|will) you (?:please )?(?:be able to |help (?:me|us) (?:with |to )?)?|(?:can|could) (?:i|we) (?:get|have) |would it be possible to |would you mind )/i;
// Most verbs after "could you" ask for work. These ask about terms instead.
const action =
  /^(?!(?:do (?:this|it|that)|know|tell|say|explain|confirm|guarantee|promise|accept|agree|start|begin|manage|handle|deliver|finish|complete|come|charge|reduce|offer|give|share|show|suggest|recommend|provide|call|check|help|see|think|work|fit|wait|travel)\b)[a-z]+\b/i;
const hindiRequest =
  /\b(?:bana|design|edit|translate|likh|taiyaar)\s+(?:kar |karna )?(?:sakte|sakti|karoge|doge|dijiye|do|denge|paoge|kar dena)\b|(?:बना|अनुवाद कर|डिज़ाइन कर|लिख|तैयार कर)\s*(?:सकते|सकती|देंगे|दीजिए|दो)/iu;
const optional = /\b(?:also|extra|additional|as well|too|bhi)\b|भी/iu;
const alternatives = /\b(?:or|ya)\b|(?<![\p{L}\p{M}])या(?![\p{L}\p{M}])/iu;
const price =
  /\b(?:budget|cost|price|fee|rate|charge|spend)\b|[\p{Sc}]|\d\s*(?:k|lakh|crore|rupees?)\b/iu;
const date =
  /\b(?:deadline|due|deliver(?:y)?|ready|finish|by|before|within|schedule|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;
const wanted =
  /\b(?:want(?:s|ed)?|request(?:s|ed)?|prefer(?:s|red)?|need(?:s|ed)?|ask(?:s|ed)? for|target|desired)\b/i;

export function proposal(clause: string, claim = "", decision = "") {
  const question =
    /\?|^\s*(?:kya\b|क्या|(?:can (?:i|we|you|it|they|there|this|that|all|someone|anyone|[a-z]+ be)|could|would|should|do you|does|how|what|which|will you|may i|when (?:can|could|will|is|are)|(?:is|are) (?:that|it|there|you|we))\b)|\b(?:ho (?:payega|paayega|jayega|sakt[ai] hai)|lag sakt[ai] hai|kar (?:sakte ho|paoge))\b|सकत[ेीा] हैं|हो जाएगा/iu;
  if (!question.test(clause)) return false;
  if (optional.test(clause) || alternatives.test(clause)) return true;
  const intro = clause.match(request);
  const rest = intro ? clause.slice(intro[0].length) : "";
  const direct =
    hindiRequest.test(clause) ||
    (intro &&
      (action.test(rest) ||
        /\b(?:get|have|help (?:me|us) with)\s*$/i.test(intro[0])));
  if (!direct) return true;
  if (decision === "budget" || price.test(claim)) return true;
  if (
    decision === "deadline" ||
    (date.test(claim) && /\b(?:by|before|within|on)\b/i.test(clause))
  )
    return (
      !wanted.test(claim) ||
      /\b(?:agreed|confirmed|guaranteed|promised|fixed)\b/i.test(claim)
    );
  return false;
}

export function qualify(
  text: string,
  span: Span,
  quote: Quote,
  claim: string,
  decision = "",
) {
  const sentence = text.slice(span.start, span.end);
  const left = quote.start - span.start;
  const right = quote.end - span.start;
  // Keep a clause intact. A comma after the condition may introduce the
  // actual request, so retain the condition if it precedes this clause.
  const before = sentence.slice(0, left);
  const after = sentence.slice(right);
  let start = Math.max(before.lastIndexOf(","), before.lastIndexOf(";")) + 1;
  if (conditional.test(before) || attributed.test(before)) start = 0;
  const cut = after.search(/[,;]/);
  let end = cut === -1 ? sentence.length : right + cut;
  const other = sentence.match(contrast);
  if (other && right > other.index!) start = 0;
  if (conditional.test(after) || /^\s*[,;]\s*(?:or\b|ya\b|या\s)/iu.test(after))
    end = sentence.length;
  const whole = sentence.slice(start, end).trim();
  let clause = whole;
  // A whole quote may cover two independent clauses. Only narrow it when
  // the positive claim names the positive side and avoids the excluded one.
  const parts = clause.split(/[,;]|\binstead of\b/i);
  if (
    parts.length === 2 &&
    !alternatives.test(clause) &&
    !negative.test(claim) &&
    !conditional.test(clause)
  ) {
    const names = claim.toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? [];
    const mentions = (part: string) =>
      names.some((word) => part.toLowerCase().includes(word));
    if (
      !negative.test(parts[0]) &&
      (negative.test(parts[1]) ||
        proposal(parts[1]) ||
        /instead of/i.test(clause)) &&
      mentions(parts[0]) &&
      !mentions(parts[1])
    )
      clause = parts[0].trim();
    if (
      negative.test(parts[0]) &&
      !negative.test(parts[1]) &&
      !mentions(parts[0]) &&
      mentions(parts[1])
    )
      clause = parts[1].trim();
  }
  const stated = other ? clause.replace(contrast, "") : clause;
  const neg = negative.test(reply(stated));
  // A clipped endpoint must not turn a budget range into one settled figure.
  const range = /\d[\d,.]*\s*k?\s*(?:to|[-–—]|se)\s*[₹$]?\s*\d/iu;
  const open =
    (decision === "budget" &&
      range.test(sentence) &&
      (!range.test(quote.text) || !range.test(claim))) ||
    (/^(?:we|i) (?:run|own|operate|have)\b/i.test(clause) &&
      !/\b(?:need|want|please|build|create|make|design|write)\b/i.test(
        clause,
      ) &&
      /\b(?:wants?|needs?|build|create|develop|deliver|make|design|request(?:s|ed)?)\b/i.test(
        claim,
      )) ||
    attributed.test(clause) ||
    tentative.test(clause) ||
    oldPlan(clause, claim) ||
    proposal(clause, claim, decision) ||
    /\b(?:asked|asks|asking|wondered|wonders)\s+(?:if|whether)\b/i.test(claim);
  const condition = conditional.test(clause);
  const swapped =
    !!other &&
    !negative.test(claim) &&
    claim.toLowerCase().includes(other[1].trim().toLowerCase());
  if (!neg && !condition && !open && !swapped && whole === clause)
    return { quote, valid: true };
  const offset = span.start + sentence.indexOf(clause, start);
  return {
    quote: {
      ...quote,
      start: offset,
      end: offset + clause.length,
      text: clause,
    },
    valid: !open && !swapped && (!neg || negative.test(claim)) && !condition,
  };
}
