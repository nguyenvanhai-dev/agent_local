export function validateLanguageOutput(text, language) {
  const value = String(text ?? "");
  const repeat = /(.{12,})\1{3,}/i.test(value);
  return {
    valid: value.trim().length > 0 && !repeat,
    reason: repeat ? "Repeated output detected." : "Output is valid.",
    language
  };
}
