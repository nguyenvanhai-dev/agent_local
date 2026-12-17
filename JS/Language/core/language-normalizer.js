export function normalizeUnicode(text) {
  return String(text ?? "").normalize("NFC");
}
