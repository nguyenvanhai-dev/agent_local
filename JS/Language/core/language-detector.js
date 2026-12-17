import { VIETNAMESE_DIACRITICS, VIETNAMESE_KEYWORDS } from "../dictionaries/vietkey.js";
import { RUSSIAN_SCRIPT, RUSSIAN_KEYWORDS } from "../dictionaries/russian.js";
import { SIMPLIFIED_CHINESE_SCRIPT, CHINESE_KEYWORDS } from "../dictionaries/chinese.js";
import { ENGLISH_US_KEYWORDS } from "../dictionaries/english-us.js";

function containsKeyword(text, keywords) {
  const words = text
    .normalize("NFC")
    .toLocaleLowerCase()
    .match(/[a-zà-ỹа-яё\u3400-\u9fff]+/giu) ?? [];
  const wordSet = new Set(words);
  return keywords.some((keyword) => wordSet.has(String(keyword).toLocaleLowerCase()));
}

export function detectLanguage(text) {
  const value = String(text ?? "").trim();
  if (!value) return "en-US";
  if (RUSSIAN_SCRIPT.test(value) || containsKeyword(value, RUSSIAN_KEYWORDS)) return "ru-RU";
  if (SIMPLIFIED_CHINESE_SCRIPT.test(value) || containsKeyword(value, CHINESE_KEYWORDS)) return "zh-CN";
  if (containsKeyword(value, VIETNAMESE_KEYWORDS) || VIETNAMESE_DIACRITICS.test(value)) return "vi-VN";
  if (containsKeyword(value, ENGLISH_US_KEYWORDS)) return "en-US";
  return "en-US";
}
