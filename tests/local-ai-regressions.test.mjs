import assert from "node:assert/strict";
import { classifyGpuFailure } from "../JS/AI/gpu-error-classifier.js";
import { getModelStopSequences } from "../JS/AI/generation-config.js";
import { GenerationGate } from "../JS/Chat/generation-gate.js";
import { findRepetitionStart } from "../JS/Chat/repetition-guard.js";
import { LanguageEngine } from "../JS/Language/core/language-engine.js";
import { WebSearchProvider } from "../JS/Search/web-search.js";

assert.equal(
  classifyGpuFailure(new Error("Failed to execute 'mapAsync' on 'GPUBuffer': A valid external Instance reference no longer exists.")),
  "GPU_DEVICE_LOST"
);
assert.equal(classifyGpuFailure(new Error("out of memory")), "INSUFFICIENT_GPU_RESOURCES");
assert.ok(getModelStopSequences("local:SmolLM2-135M-Instruct-Q2_K.gguf").includes("<|im_end|>"));

const gate = new GenerationGate();
assert.equal(gate.tryAcquire(), true);
assert.equal(gate.tryAcquire(), false);
gate.release();
assert.equal(gate.tryAcquire(), true);

assert.equal(findRepetitionStart("Normal answer " + "/".repeat(40)), 14);
assert.equal(findRepetitionStart("the same phrase ".repeat(5)) >= 0, true);
assert.equal(findRepetitionStart("A unique, useful answer."), -1);

const language = new LanguageEngine();
assert.equal(language.process("Xin chào, tôi cần trợ giúp").language, "vi-VN");
language.setMode("fixed", "zh-CN");
assert.equal(language.process("Hello").language, "zh-CN");

const originalFetch = globalThis.fetch;
let requestedUrl;
globalThis.fetch = async (url) => {
  requestedUrl = new URL(url);
  return {
    ok: true,
    json: async () => ({
      query: {
        pages: {
          1: { index: 1, title: "Test", extract: "A test excerpt.", fullurl: "https://vi.wikipedia.org/wiki/Test" }
        }
      }
    })
  };
};
try {
  const results = await new WebSearchProvider().search("câu hỏi", "vi-VN");
  assert.equal(requestedUrl.hostname, "vi.wikipedia.org");
  assert.equal(requestedUrl.searchParams.get("gsrsearch"), "câu hỏi");
  assert.equal(results[0].title, "Test");
} finally {
  globalThis.fetch = originalFetch;
}

console.log("Local AI regression tests passed.");
