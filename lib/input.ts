import { stamp } from "./split";

// "+91 98765 43210: need a logo" is how an unsaved contact looks in a chat.
// Number the senders, so two of them stay two people after masking.
const sender = new RegExp(
  "^([ \\t]*(?:" +
    stamp.source.slice(1) +
    ")?)(\\+?\\d[\\d ()-]{8,}\\d)(?=:\\s)",
  "gimu",
);

export function mask(text: string) {
  const people = new Map<string, string>();
  return text
    .replace(sender, (_, before: string, number: string) => {
      const digits = number.replace(/\D/g, "").slice(-10);
      if (!people.has(digits)) people.set(digits, "Phone " + (people.size + 1));
      return before + people.get(digits);
    })
    .replace(
      /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}/gu,
      "[email]",
    )
    .replace(
      /(?:\+[ \t]*)?(?:[(\[]\s*)?\d(?:[ \t()[\]-]*\d){9,}(?:[)\]])?/g,
      (candidate, offset, source: string) => {
        const digits = candidate.replace(/\D/g, "");
        const before = source.slice(0, offset);
        const after = source.slice(offset + candidate.length);
        if (
          digits.length > 13 ||
          /[0-9]\s*[- ]\s*$/.test(before) ||
          /(?:\p{Sc}|\b(?:rs|inr|usd)\.?)\s*$/iu.test(before) ||
          /^\s*\p{Sc}/u.test(after)
        )
          return candidate;
        if (
          /^\d{1,2}[- ]\d{1,2}[- ]\d{4}\b|^\d{4}[- ]\d{1,2}[- ]\d{1,2}\b/.test(
            candidate,
          )
        )
          return candidate;
        return "[phone]";
      },
    );
}
