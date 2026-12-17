export const LANGUAGE_CONFIG = Object.freeze({
  defaultMode: "auto",
  defaultLanguage: "en-US",
  supportedLanguages: Object.freeze([
    { code: "vi-VN", name: "Tiếng Việt", shortCode: "vi" },
    { code: "ru-RU", name: "Русский", shortCode: "ru" },
    { code: "en-US", name: "English (US)", shortCode: "en" },
    { code: "zh-CN", name: "简体中文", shortCode: "zh" }
  ])
});

export function getLanguageInstruction(language, reasoningMode = true) {
  const languageName = LANGUAGE_CONFIG.supportedLanguages.find((entry) => entry.code === language)?.name
    ?? LANGUAGE_CONFIG.defaultLanguage;
  const reasoningInstruction = reasoningMode
    ? "Reason carefully, check assumptions privately, then give a concise explanation and state uncertainty; do not reveal hidden chain-of-thought."
    : "Give a direct, concise answer.";
  return `Respond in ${languageName}. ${reasoningInstruction}`;
}
