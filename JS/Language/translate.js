import { LANGUAGE_CONFIG } from "./config/language-config.js";

export const SUPPORTED_LANGUAGES = Object.freeze(
  LANGUAGE_CONFIG.supportedLanguages.map((language) => language.code)
);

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

export function appendTranslationDirective(messages, sourceLanguage, targetLanguage) {
  if (!messages?.length) throw new TypeError("Messages are required.");
  if (!SUPPORTED_LANGUAGES.includes(sourceLanguage) || !SUPPORTED_LANGUAGES.includes(targetLanguage)) {
    throw new TypeError("Unsupported translation language.");
  }
  const system = messages[0]?.role === "system" ? messages[0] : null;
  if (!system) throw new TypeError("A system message is required.");
  system.content += `\nTranslation task: translate the user's content from ${sourceLanguage} to ${targetLanguage}. Return only the natural translation, preserving code, URLs, numbers, names, and technical terms.`;
  return messages;
}
