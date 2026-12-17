import assert from "node:assert/strict";
import { classifyGpuFailure } from "../JS/AI/gpu-error-classifier.js";
import { inspectWebGPUCompatibility } from "../JS/AI/webgpu-compatibility.js";
import { getModelStopSequences } from "../JS/AI/generation-config.js";
import { GenerationGate } from "../JS/Chat/generation-gate.js";
import { ConversationManager } from "../JS/Chat/conversation-manager.js";
import { findRepetitionStart } from "../JS/Chat/repetition-guard.js";
import { ReasoningStreamParser } from "../JS/Chat/streaming.js";
import { LanguageEngine } from "../JS/Language/core/language-engine.js";
import { getLanguageInstruction } from "../JS/Language/config/language-config.js";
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
  ).knownDeviceLossRisk,
  true
);
assert.equal(
  inspectWebGPUCompatibility(
    { info: { vendor: "NVIDIA", architecture: "RTX" } },
    "Mozilla/5.0 (X11; Linux x86_64)"
  ).knownDeviceLossRisk,
  false
);
assert.equal(
  inspectWebGPUCompatibility(
    { info: {} },
    "Mozilla/5.0 (Linux; Android 14)"
  ).knownDeviceLossRisk,
  false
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
assert.match(getLanguageInstruction("vi-VN"), /only in Tiếng Việt/);
assert.match(getLanguageInstruction("vi-VN"), /do not switch languages/);

const reasoningParser = new ReasoningStreamParser();
assert.deepEqual(reasoningParser.push("<thi"), { answer: "", reasoning: "" });
assert.deepEqual(reasoningParser.push("nk>Private thought</think>Answer"), {
  answer: "Answer",
  reasoning: "Private thought"
});
assert.deepEqual(reasoningParser.finish(), { answer: "", reasoning: "", incomplete: false });
const incompleteReasoningParser = new ReasoningStreamParser();
assert.deepEqual(incompleteReasoningParser.push("<think>unfinished"), {
  answer: "",
  reasoning: "unfinished"
});
assert.deepEqual(incompleteReasoningParser.finish(), { answer: "", reasoning: "", incomplete: true });
const partialTagParser = new ReasoningStreamParser();
assert.deepEqual(partialTagParser.push("<thi"), { answer: "", reasoning: "" });
assert.deepEqual(partialTagParser.finish(), { answer: "", reasoning: "", incomplete: false });

const restoredConversation = new ConversationManager().restore([{
  id: "legacy",
  title: "Legacy reasoning",
  messages: [{
    id: "legacy-message",
    role: "assistant",
    content: "<think>English planning text</think>Trả lời bằng tiếng Việt.",
    status: "complete"
  }]
}]).getConversation("legacy");
assert.equal(restoredConversation.messages[0].content, "Trả lời bằng tiếng Việt.");
assert.equal(restoredConversation.messages[0].reasoning, "English planning text");

const originalFetch = globalThis.fetch;
let requestedUrl;
globalThis.fetch = async (url) => {
  requestedUrl = new URL(url);
  return {
    ok: true,
    json: async () => ({
      query: {
        pages: {
          1: {
            index: 1,
            title: "Việt Nam",
            extract: "Việt Nam là một quốc gia ở Đông Nam Á.",
            fullurl: "https://vi.wikipedia.org/wiki/Vi%E1%BB%87t_Nam"
          },
          2: {
            index: 2,
            title: "Genshin Impact",
            extract: "An unrelated video game.",
            fullurl: "https://vi.wikipedia.org/wiki/Genshin_Impact"
          },
          3: {
            index: 3,
            title: "Loạn luân",
            extract: "An unrelated topic.",
            fullurl: "https://vi.wikipedia.org/wiki/Lo%E1%BA%A1n_lu%C3%A2n"
          }
        }
      }
    })
  };
};
try {
  const results = await new WebSearchProvider().search(
    "Việt Nam là quốc gia như thế nào, hãy kết nối internet và lọc từ Wikipedia",
    "vi-VN"
  );
  assert.equal(requestedUrl.hostname, "vi.wikipedia.org");
  assert.equal(requestedUrl.searchParams.get("gsrsearch"), "viet nam quoc gia");
  assert.deepEqual(results.map((result) => result.title), ["Việt Nam"]);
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
