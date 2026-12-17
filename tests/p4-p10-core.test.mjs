import assert from "node:assert/strict";
import { LanguageEngine } from "../JS/Language/core/language-engine.js";
import { buildTranslationPrompt, SUPPORTED_LANGUAGES } from "../JS/Language/translate.js";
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
