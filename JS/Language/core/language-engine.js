import { detectLanguage } from "./language-detector.js";
import { normalizeUnicode } from "./language-normalizer.js";
import { validateLanguageOutput } from "./language-validator.js";
import { LANGUAGE_CONFIG, getLanguageInstruction } from "../config/language-config.js";

export class LanguageEngine {
  constructor() {
    this.mode = "auto";
    this.fixedLanguage = LANGUAGE_CONFIG.defaultLanguage;
  }

  setMode(mode, fixedLanguage = "en-US") {
    this.mode = mode === "fixed" ? "fixed" : "auto";
    this.fixedLanguage = LANGUAGE_CONFIG.supportedLanguages.some((entry) => entry.code === fixedLanguage)
      ? fixedLanguage
      : "en-US";
  }

  process(text) {
    const normalized = normalizeUnicode(text);
    const detected = detectLanguage(normalized);
    const language = this.mode === "fixed" ? this.fixedLanguage : detected;
    return {
      text: normalized,
      language,
      instruction: getLanguageInstruction(language),
      validation: validateLanguageOutput(normalized, language)
    };
  }
}
