import { detectLanguage } from "./language-detector.js";
import { normalizeUnicode } from "./language-normalizer.js";
import { validateLanguageOutput } from "./language-validator.js";
import { LANGUAGE_CONFIG, getLanguageInstruction } from "../config/language-config.js";

export class LanguageEngine {
  constructor() {
    this.mode = "auto";
    this.fixedLanguage = LANGUAGE_CONFIG.defaultLanguage;
    this.lastLanguage = LANGUAGE_CONFIG.defaultLanguage;
  }

  setMode(mode, fixedLanguage = "en-US") {
    this.mode = mode === "fixed" ? "fixed" : "auto";
    this.fixedLanguage = LANGUAGE_CONFIG.supportedLanguages.some((entry) => entry.code === fixedLanguage)
      ? fixedLanguage
      : "en-US";
    if (this.mode === "fixed") this.lastLanguage = this.fixedLanguage;
  }

  process(text, previousLanguage = null) {
    const normalized = normalizeUnicode(text);
    const detected = detectLanguage(normalized);
    const requested = this.detectRequestedLanguage(normalized);
    let language = this.mode === "fixed" ? this.fixedLanguage : requested ?? detected;
    if (this.mode === "auto" && !requested && /^(?:hi|hello|ok|yes|no|thanks|cảm ơn|xin chào)$/i.test(normalized.trim())) {
      language = previousLanguage && LANGUAGE_CONFIG.supportedLanguages.some((entry) => entry.code === previousLanguage)
        ? previousLanguage
        : language;
    }
    this.lastLanguage = language;
    return {
      text: normalized,
      language,
      requestedTargetLanguage: requested,
      intent: requested ? "translation" : "chat",
      instruction: getLanguageInstruction(language),
      validation: validateLanguageOutput(normalized, language)
    };
  }

  detectRequestedLanguage(text) {
    const value = text.normalize("NFC").toLocaleLowerCase();
    const patterns = [
      [/dịch.{0,30}(?:sang|thành|ra).{0,20}(?:tiếng việt|vietnamese|việt nam)|(?:sang|thành|ra).{0,12}tiếng việt|vietnamese/, "vi-VN"],
      [/translate.{0,30}(?:to|into).{0,20}(?:english|en-us)|dịch.{0,30}(?:sang|thành|ra).{0,20}(?:tiếng anh|english)/, "en-US"],
      [/перевед.{0,30}(?:на|в).{0,20}рус|dịch.{0,30}(?:sang|thành|ra).{0,20}tiếng nga|translate.{0,30}(?:to|into).{0,20}russian/, "ru-RU"],
      [/翻译.{0,20}(?:成|为).{0,20}(?:中文|简体中文)|dịch.{0,30}(?:sang|thành|ra).{0,20}(?:tiếng trung|中文)|translate.{0,30}(?:to|into).{0,20}(?:chinese|zh-cn)/, "zh-CN"]
    ];
    for (const [pattern, language] of patterns) {
      if (pattern.test(value)) return language;
    }
    return null;
  }

  validateOutput(text, language) {
    return validateLanguageOutput(text, language);
  }
}
