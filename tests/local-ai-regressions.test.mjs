import assert from "node:assert/strict";
import { classifyGpuFailure } from "../JS/AI/gpu-error-classifier.js";
import {
  DEFAULT_GENERATION_CONFIG,
  getModelRequestOverrides,
  getModelStopSequences
} from "../JS/AI/generation-config.js";
import { inspectWebGPUCompatibility, probeWebGPUAdapter } from "../JS/AI/webgpu-compatibility.js";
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
assert.deepEqual(getModelRequestOverrides("Qwen3-0.6B-q4f16_1-MLC"), {
  extra_body: { enable_thinking: false }
});
assert.deepEqual(getModelRequestOverrides("Qwen3-1.7B-q4f16_1-MLC"), {
  extra_body: { enable_thinking: false }
});
assert.deepEqual(getModelRequestOverrides("Llama-3.2-1B-Instruct-q4f16_1-MLC"), {});
const probedBuffer = { destroyed: false, destroy() { this.destroyed = true; } };
const probeDevice = {
  queue: {
    writeBuffer() {},
    async onSubmittedWorkDone() {}
  },
  lost: new Promise(() => {}),
  pushErrorScope() {},
  async popErrorScope() { return null; },
  createBuffer({ size }) {
    assert.equal(size, 256);
    return probedBuffer;
  },
  destroy() {}
};
const gpuProbe = await probeWebGPUAdapter({
  limits: { maxBufferSize: 1024, maxStorageBufferBindingSize: 512 },
  features: new Set(["shader-f16"]),
  async requestDevice() { return probeDevice; }
});
assert.equal(gpuProbe.bufferProbePassed, true);
assert.equal(gpuProbe.maxStorageBufferBindingSize, 512);
assert.equal(probedBuffer.destroyed, true);
await assert.rejects(
  probeWebGPUAdapter({
    async requestDevice() {
      return {
        queue: { writeBuffer() {}, async onSubmittedWorkDone() {} },
        lost: new Promise(() => {}),
        createBuffer() { throw new Error("GPU out of memory"); },
        destroy() {}
      };
    }
  }),
  (error) => error.code === "INSUFFICIENT_GPU_RESOURCES"
);
await assert.rejects(
  probeWebGPUAdapter({
    async requestDevice() {
      return {
        queue: { writeBuffer() {}, async onSubmittedWorkDone() {} },
        lost: Promise.resolve({ reason: "unknown", message: "simulated device loss" }),
        createBuffer() { return { destroy() {} }; },
        destroy() {}
      };
    }
  }),
  (error) => error.code === "GPU_DEVICE_LOST"
);
await assert.rejects(
  probeWebGPUAdapter({ async requestDevice() { throw new Error("device request rejected"); } }),
  (error) => error.code === "GPU_DEVICE_INITIALIZATION_FAILED"
);
await assert.rejects(
  probeWebGPUAdapter(null),
  (error) => error.code === "GPU_DEVICE_INITIALIZATION_FAILED"
);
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
assert.match(getLanguageInstruction("vi-VN"), /main question first/);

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
assert.deepEqual(partialTagParser.finish(), { answer: "<thi", reasoning: "", incomplete: false });
const literalTagParser = new ReasoningStreamParser();
assert.deepEqual(literalTagParser.push("The literal <think> tag"), {
  answer: "The literal <think> tag",
  reasoning: ""
});
assert.deepEqual(literalTagParser.finish(), { answer: "", reasoning: "", incomplete: false });
const unmatchedClosingParser = new ReasoningStreamParser();
assert.deepEqual(unmatchedClosingParser.push("This text includes </think> literally"), {
  answer: "This text includes </think> literally",
  reasoning: ""
});
assert.equal(
  new ReasoningStreamParser().finish().answer,
  ""
);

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
assert.equal(
  new LanguageEngine().validateOutput("Здравствуй это длинный текст для тестирования языка", "vi-VN").valid,
  false
);
assert.equal(
  new LanguageEngine().validateOutput("`你好这是一个代码示例` English prose only.", "en-US").valid,
  true
);

function createResponseHarness(outputs) {
  const calls = [];
  let aborts = 0;
  const controller = Object.create(ChatController.prototype);
  controller.generationConfig = { ...DEFAULT_GENERATION_CONFIG };
  controller.languageEngine = new LanguageEngine();
  controller.runtime = {
    modelId: "Qwen3-0.6B-q4f16_1-MLC",
    abortGeneration() { aborts += 1; },
    async generate(messages, options) {
      calls.push({ messages, options });
      const output = outputs.shift();
      if (output.text) options.onToken(output.text);
      return { status: output.status ?? "model-ready" };
    }
  };
  const stream = {
    message: { status: "streaming", content: "", reasoning: "" },
    appendChunk(text) { this.message.content += text; },
    appendReasoning(text) { this.message.reasoning += text; },
    reset() { this.message.content = ""; this.message.reasoning = ""; },
    cancel(message) { this.message.status = "cancelled"; this.message.errorMessage = message; },
    fail(error) { this.message.status = "error"; this.message.errorMessage = error.message; },
    finish() { this.message.status = "complete"; }
  };
  return {
    controller,
    stream,
    calls,
    get aborts() { return aborts; }
  };
}

const originalDocument = globalThis.document;
if (!originalDocument) globalThis.document = { querySelector: () => null };
const { ChatController } = await import("../JS/Chat/chat-controller.js");
if (!originalDocument) delete globalThis.document;

const invalidOutputHarness = createResponseHarness([
  { text: "Привіт це довга відповідь російською мовою" },
  { text: "Hà Nội là thủ đô của Việt Nam." }
]);
await invalidOutputHarness.controller.generateAssistantResponse(
  [{ role: "system", content: "Be helpful." }, { role: "user", content: "Thủ đô Việt Nam là gì?" }],
  { language: "vi-VN" },
  invalidOutputHarness.stream
);
assert.equal(invalidOutputHarness.calls.length, 2);
assert.equal(invalidOutputHarness.stream.message.status, "complete");
assert.equal(invalidOutputHarness.stream.message.content, "Hà Nội là thủ đô của Việt Nam.");
assert.match(invalidOutputHarness.calls[1].messages[0].content, /answer only in Tiếng Việt/);
assert.equal(invalidOutputHarness.calls[1].options.temperature, 0.2);

const emptyOutputHarness = createResponseHarness([
  {},
  { text: "Hà Nội là thủ đô của Việt Nam." }
]);
await emptyOutputHarness.controller.generateAssistantResponse(
  [{ role: "system", content: "Be helpful." }, { role: "user", content: "Thủ đô Việt Nam là gì?" }],
  { language: "vi-VN" },
  emptyOutputHarness.stream
);
assert.equal(emptyOutputHarness.calls.length, 2);
assert.equal(emptyOutputHarness.stream.message.status, "complete");
assert.equal(emptyOutputHarness.stream.message.content, "Hà Nội là thủ đô của Việt Nam.");

const repeatedOutputHarness = createResponseHarness([
  { text: "!".repeat(32), status: "generation-cancelled" },
  { text: "Hà Nội là thủ đô của Việt Nam." }
]);
await repeatedOutputHarness.controller.generateAssistantResponse(
  [{ role: "system", content: "Be helpful." }, { role: "user", content: "Thủ đô Việt Nam là gì?" }],
  { language: "vi-VN" },
  repeatedOutputHarness.stream
);
assert.equal(repeatedOutputHarness.calls.length, 2);
assert.equal(repeatedOutputHarness.aborts, 1);
assert.equal(repeatedOutputHarness.stream.message.status, "complete");
assert.equal(repeatedOutputHarness.stream.message.content, "Hà Nội là thủ đô của Việt Nam.");

const failedRetryHarness = createResponseHarness([
  { text: "!".repeat(32), status: "generation-cancelled" },
  { text: "!".repeat(32), status: "generation-cancelled" }
]);
await failedRetryHarness.controller.generateAssistantResponse(
  [{ role: "system", content: "Be helpful." }, { role: "user", content: "Trả lời câu hỏi này." }],
  { language: "vi-VN" },
  failedRetryHarness.stream
);
assert.equal(failedRetryHarness.calls.length, 2);
assert.equal(failedRetryHarness.stream.message.status, "error");
assert.equal(failedRetryHarness.stream.message.content, "");
assert.match(failedRetryHarness.stream.message.errorMessage, /sau một lần thử lại/);

const userCancelledHarness = createResponseHarness([
  { text: "Một phần trả lời", status: "generation-cancelled" }
]);
await userCancelledHarness.controller.generateAssistantResponse(
  [{ role: "system", content: "Be helpful." }, { role: "user", content: "Hỏi đi." }],
  { language: "vi-VN" },
  userCancelledHarness.stream
);
assert.equal(userCancelledHarness.calls.length, 1);
assert.equal(userCancelledHarness.stream.message.status, "cancelled");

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
  terminated = false;

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  postMessage(message) {
    this.lastMessage = message;
  }

  terminate() {
    this.terminated = true;
  }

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

  const failedRuntime = new LocalAIRuntime();
  failedRuntime.createWorker();
  const workerBeforeLoss = failedRuntime.worker;
  const initializePromise = failedRuntime.request("INITIALIZE");
  const initializeRequestId = workerBeforeLoss.lastMessage.requestId;
  workerBeforeLoss.respond({
    type: "ERROR",
    requestId: initializeRequestId,
    operation: "INITIALIZE",
    code: "GPU_DEVICE_LOST",
    message: "simulated device loss"
  });
  await assert.rejects(initializePromise, (error) => error.code === "GPU_DEVICE_LOST");
  assert.equal(workerBeforeLoss.terminated, true);
  assert.equal(failedRuntime.worker, null);

  const timedRuntime = new LocalAIRuntime();
  timedRuntime.createWorker();
  const timeoutPromise = timedRuntime.request("GENERATE");
  const [timeoutId, pendingRequest] = timedRuntime.pendingRequests.entries().next().value;
  pendingRequest.timeoutMs = 1;
  timedRuntime.refreshRequestTimeout(timeoutId, pendingRequest);
  const originalConsoleError = console.error;
  let structuredFailure;
  console.error = (message) => { structuredFailure = message; };
  try {
    await assert.rejects(timeoutPromise, (error) => error.code === "REQUEST_TIMEOUT");
  } finally {
    console.error = originalConsoleError;
  }
  assert.equal(JSON.parse(structuredFailure).code, "REQUEST_TIMEOUT");
  assert.equal(timedRuntime.worker, null);
} finally {
  globalThis.Worker = OriginalWorker;
}

console.log("Local AI regression tests passed.");
