const MARKERS = {
  vi: [/[\u00C0-\u1EF9]/, /\b(của|là|được|không|tôi|bạn)\b/i],
  ru: [/[а-яё]/i],
  zh: [/[\u3400-\u9FFF]/],
  en: [/[A-Za-z]/]
};

export function detectLanguage(text) {
  const value = String(text ?? "").trim();
  if (!value) return "en-US";
  if (MARKERS.vi.some((pattern) => pattern.test(value))) return "vi-VN";
  if (MARKERS.ru.some((pattern) => pattern.test(value))) return "ru-RU";
  if (MARKERS.zh.some((pattern) => pattern.test(value))) return "zh-CN";
  return "en-US";
}
