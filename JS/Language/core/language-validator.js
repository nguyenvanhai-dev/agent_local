export function validateLanguageOutput(text, language) {
  const value = String(text ?? "");
  const repeat = /(.{12,})\1{3,}/i.test(value);
  const cyrillic = (value.match(/[а-яёіїєґ]/giu) ?? []).length;
  const han = (value.match(/[\u3400-\u9fff]/gu) ?? []).length;
  const latin = (value.match(/[A-Za-z]/g) ?? []).length;
  let scriptMismatch = false;
  if (language === "ru-RU") scriptMismatch = cyrillic === 0 && (latin > 20 || han > 20);
  if (language === "vi-VN" || language === "en-US") scriptMismatch = cyrillic > 20 || han > 20;
  if (language === "zh-CN") scriptMismatch = han === 0 && (latin > 20 || cyrillic > 20);
  return {
    valid: value.trim().length > 0 && !repeat && !scriptMismatch,
    reason: repeat
      ? "Repeated output detected."
      : scriptMismatch
        ? "Generated text appears to use a different language script."
        : "Output is valid.",
    language
  };
}
