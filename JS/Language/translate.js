export const SUPPORTED_LANGUAGES = Object.freeze(["vi-VN", "ru-RU", "en-US", "zh-CN"]);

export function buildTranslationPrompt(text, sourceLanguage, targetLanguage) {
  if (!SUPPORTED_LANGUAGES.includes(sourceLanguage) || !SUPPORTED_LANGUAGES.includes(targetLanguage)) {
    throw new TypeError("Unsupported translation language.");
  }
  return [
    "Translate the text accurately.",
    `Source language: ${sourceLanguage}`,
    `Target language: ${targetLanguage}`,
    "Preserve code blocks, URLs, numbers, and technical terms.",
    "Return only the translated text.",
    text
  ].join("\n");
}
