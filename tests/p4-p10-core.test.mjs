import assert from "node:assert/strict";
import { LanguageEngine } from "../JS/Language/core/language-engine.js";
import { buildTranslationPrompt, SUPPORTED_LANGUAGES } from "../JS/Language/translate.js";
import { detectLanguage } from "../JS/Language/core/language-detector.js";
import { validateLanguageOutput } from "../JS/Language/core/language-validator.js";
import { chunkText } from "../JS/Knowledge/chunker.js";
import { createLocalEmbedding, cosineSimilarity } from "../JS/Knowledge/local-embeddings.js";
import { buildTrainingRow, exportJsonl } from "../JS/FineTuning/dataset-builder.js";

const language = new LanguageEngine();
language.setMode("fixed", "vi-VN");
const processed = language.process("Xin chào");
assert.equal(processed.language, "vi-VN");
assert.equal(processed.validation.valid, true);

assert.equal(SUPPORTED_LANGUAGES.length, 4);
assert.match(buildTranslationPrompt("Hello", "en-US", "vi-VN"), /Source language: en-US/);

assert.equal(detectLanguage("Xin chào, tôi cần sửa lỗi"), "vi-VN");
assert.equal(detectLanguage("Xin chao toi muon sua loi"), "vi-VN");
assert.equal(detectLanguage("This is a local AI"), "en-US");
assert.equal(detectLanguage("Please translate this into Vietnamese"), "en-US");
assert.equal(detectLanguage("Hello, how are you?"), "en-US");
assert.equal(detectLanguage("Привет, как дела?"), "ru-RU");
assert.equal(detectLanguage("你好，最近怎么样？"), "zh-CN");
assert.equal(detectLanguage("A unique answer"), "en-US");

language.setMode("auto", "vi-VN");
const vietnameseTranslation = language.process("Dịch câu này sang tiếng Anh");
assert.equal(vietnameseTranslation.language, "en-US");
assert.equal(vietnameseTranslation.intent, "translation");
const toVietnameseTranslation = language.process("Translate this into Vietnamese");
assert.equal(toVietnameseTranslation.language, "vi-VN");
assert.equal(toVietnameseTranslation.intent, "translation");
const russianTranslation = language.process("Переведи это на русский");
assert.equal(russianTranslation.language, "ru-RU");
assert.equal(russianTranslation.intent, "translation");
assert.equal(validateLanguageOutput("Привіт ".repeat(4), "vi-VN").valid, false);

const chunks = chunkText("A".repeat(1800), 800, 100);
assert.equal(chunks.length, 3);
assert.ok(cosineSimilarity(createLocalEmbedding("javascript local ai"), createLocalEmbedding("javascript ai")) > 0);

const row = buildTrainingRow([
  { role: "user", content: "Hello" },
  { role: "assistant", content: "Hi" }
]);
assert.equal(row.messages.length, 2);
const jsonl = exportJsonl([{ messages: row.messages }]);
assert.equal(jsonl.split("\n").length, 1);

console.log("P4-P10 core tests passed.");
