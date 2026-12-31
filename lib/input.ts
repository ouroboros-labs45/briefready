export function mask(text: string) {
  return text
    .replace(/[\p{L}\p{N}._%+-]+@(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}/gu, "[email]")
    .replace(/(?:\+?\d|\(\d)(?:[\s().-]*\d){6,}/g, "[phone]");
}
