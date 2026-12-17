import { VIETNAMESE_DIACRITICS, VIETNAMESE_KEYWORDS } from "../dictionaries/vietkey.js";
import { RUSSIAN_SCRIPT, RUSSIAN_KEYWORDS } from "../dictionaries/russian.js";
import { SIMPLIFIED_CHINESE_SCRIPT, CHINESE_KEYWORDS } from "../dictionaries/chinese.js";
import { ENGLISH_US_KEYWORDS } from "../dictionaries/english-us.js";

function containsKeyword(text, keywords) {
  const lower = text.toLocaleLowerCase();
  return keywords.some((keyword) => lower.includes(keyword));
}

export function detectLanguage(text) {
  const value = String(text ?? "").trim();
  if (!value) return "en-US";
  if (containsKeyword(value, VIETNAMESE_KEYWORDS) || VIETNAMESE_DIACRITICS.test(value)) return "vi-VN";
  if (RUSSIAN_SCRIPT.test(value) || containsKeyword(value, RUSSIAN_KEYWORDS)) return "ru-RU";
  if (SIMPLIFIED_CHINESE_SCRIPT.test(value) || containsKeyword(value, CHINESE_KEYWORDS)) return "zh-CN";
  if (containsKeyword(value, ENGLISH_US_KEYWORDS)) return "en-US";
  return "en-US";
}
