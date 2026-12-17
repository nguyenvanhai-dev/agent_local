import assert from "node:assert/strict";
import { classifyGpuFailure } from "../JS/AI/gpu-error-classifier.js";
import { inspectWebGPUCompatibility } from "../JS/AI/webgpu-compatibility.js";
import { getModelStopSequences } from "../JS/AI/generation-config.js";
import { GenerationGate } from "../JS/Chat/generation-gate.js";
import { findRepetitionStart } from "../JS/Chat/repetition-guard.js";
import { LanguageEngine } from "../JS/Language/core/language-engine.js";
import { WebSearchProvider } from "../JS/Search/web-search.js";
import { LocalAIRuntime } from "../JS/AI/runtime.js";

assert.equal(
  classifyGpuFailure(new Error("Failed to execute 'mapAsync' on 'GPUBuffer': A valid external Instance reference no longer exists.")),
  "GPU_DEVICE_LOST"
);
assert.equal(classifyGpuFailure(new Error("out of memory")), "INSUFFICIENT_GPU_RESOURCES");
assert.equal(
  inspectWebGPUCompatibility(
    { info: { vendor: "Qualcomm", architecture: "Adreno-730" } },
    "Mozilla/5.0 (Linux; Android 14)"
  ).webLLMSupported,
  false
);
assert.equal(
  inspectWebGPUCompatibility(
    { info: { vendor: "NVIDIA", architecture: "RTX" } },
    "Mozilla/5.0 (X11; Linux x86_64)"
  ).webLLMSupported,
  true
);
assert.equal(
  inspectWebGPUCompatibility(
    { info: {} },
    "Mozilla/5.0 (Linux; Android 14)"
  ).webLLMSupported,
  true
);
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

const OriginalWorker = globalThis.Worker;
class TestWorker {
  listeners = new Map();
  lastMessage = null;

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  postMessage(message) {
    this.lastMessage = message;
  }

  terminate() {}

  respond(data) {
    this.listeners.get("message")?.({ data });
  }
}
globalThis.Worker = TestWorker;
try {
  const runtime = new LocalAIRuntime();
  runtime.createWorker();
  runtime.runtimeReady = true;
  const loadPromise = runtime.loadModel("test-model", { contextWindow: 2048 });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(runtime.worker.lastMessage.contextWindow, 2048);
  runtime.worker.respond({
    type: "STATUS",
    requestId: runtime.worker.lastMessage.requestId,
    status: "model-ready",
    modelId: "test-model",
    complete: true
  });
  await loadPromise;
} finally {
  globalThis.Worker = OriginalWorker;
}

console.log("Local AI regression tests passed.");
