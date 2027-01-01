const month = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
const dayOnly =
  /\b(?:by|before|on|due|deadline|deliver(?:y)?|ready|send|launch|finish|submit)\s*:?\s*(?:the\s+)?(?:[1-9]|[12]\d|3[01])(?:st|nd|rd|th)?\b(?=\s*(?:[,.!?।;]|$|(?:of|please|morning|evening|night)\b))|(?<![0-9०-९])(?:[0-9०-९]{1,2})\s*(?:taa?ri[kq]h?|तारीख|तारीख़|तारीक|तक|tak\b|ko\b|को)(?=\s|[,.!?।]|$)/iu;
export function missingMonth(text: string) {
  return (
    dayOnly.test(text) &&
    !fixedDate.test(text) &&
    !new RegExp(
      "\\b(?:this month|next month|of " +
        month +
        ")\\b|जनवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर",
      "iu",
    ).test(text)
  );
}
/** Words that point at a time, including "in two weeks" and "before Diwali". */
export const timing = new RegExp(
  "\\b(?:deadline|due|(?:by|before|within|in)\\s+(?:the\\s+)?(?:next|end|this|\\d+|one|two|three|a (?:day|week|month)|evening|morning|night|diwali|holi|eid|christmas|new year|" +
    month +
    ")|next (?:week|month)|\\d+\\s*(?:din|hafte|mahine)|asap|quickly|jaldi|urgent|soon)\\b|जल्दी",
  "iu",
);

/** A day or date the client named. "Soon" and "jaldi" are not in here. */
export const fixedDate =
  /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tomorrow|\d{1,2}[/-]\d{1,2}|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2})\b|कल|सोमवार|मंगलवार|बुधवार|गुरुवार|शुक्रवार|शनिवार|रविवार/iu;
