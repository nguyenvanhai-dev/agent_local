import { detectLanguage } from "./language-detector.js";
import { normalizeUnicode } from "./language-normalizer.js";
import { validateLanguageOutput } from "./language-validator.js";

export class LanguageEngine {
  constructor() {
    this.mode = "auto";
    this.fixedLanguage = "en-US";
  }

  setMode(mode, fixedLanguage = "en-US") {
    this.mode = mode === "fixed" ? "fixed" : "auto";
    this.fixedLanguage = ["vi-VN", "ru-RU", "en-US", "zh-CN"].includes(fixedLanguage)
      ? fixedLanguage
      : "en-US";
  }

  process(text) {
    const normalized = normalizeUnicode(text);
    const detected = detectLanguage(normalized);
    const language = this.mode === "fixed" ? this.fixedLanguage : detected;
    return { text: normalized, language, validation: validateLanguageOutput(normalized, language) };
  }
}
