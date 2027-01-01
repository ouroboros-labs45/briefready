export function mask(text: string) {
  return text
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
