export function validateLanguageOutput(text, language) {
  const value = String(text ?? "");
  const prose = value
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/https?:\/\/\S+/gi, " ");
  const repeat = /(.{12,})\1{3,}/i.test(prose);
  const letters = prose.match(/\p{L}/gu) ?? [];
  const count = (pattern) => (prose.match(pattern) ?? []).length;
  const cyrillic = count(/\p{Script=Cyrillic}/gu);
  const han = count(/\p{Script=Han}/gu);
  const latin = count(/\p{Script=Latin}/gu);
  const other = count(/[\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Hangul}\p{Script=Hebrew}\p{Script=Thai}]/gu);
  let foreign = language === "ru-RU"
    ? han + other
    : language === "zh-CN"
      ? cyrillic + other
      : cyrillic + han + other;
  if (language === "ru-RU" && cyrillic / Math.max(letters.length, 1) < 0.1) foreign += latin;
  if (language === "zh-CN" && han / Math.max(letters.length, 1) < 0.1) foreign += latin;
  const scriptMismatch = letters.length >= 8
    && foreign >= 6
    && foreign / letters.length >= 0.25;
  const malformedUnicode = count(/\uFFFD/g) > 0
    || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(prose);
  return {
    valid: value.trim().length > 0 && !repeat && !scriptMismatch && !malformedUnicode,
    reason: repeat
      ? "Repeated output detected."
      : malformedUnicode
        ? "Generated text contains malformed Unicode or control characters."
        : scriptMismatch
          ? "Generated text appears to use a different language script."
          : "Output is valid.",
    language
  };
}
