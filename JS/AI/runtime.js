import { ModelCatalog } from "./model-catalog.js";
import { canAttemptWebGPULoad } from "./runtime-mode.js";

let requestSequence = 0;
const REQUEST_IDLE_TIMEOUTS_MS = Object.freeze({
  INITIALIZE: 90_000,
  LOAD_MODEL: 300_000,
  GENERATE: 300_000,
  UNLOAD: 60_000,
  CACHE_STATUS: 60_000,
  CACHE_REMOVE: 60_000
});

function createRequestId() {
  return globalThis.crypto?.randomUUID?.() ?? `runtime-${Date.now()}-${requestSequence++}`;
}

export class RuntimeError extends Error {
  constructor(message, code = "RUNTIME_ERROR", operation = "") {
    super(message);
    this.name = "RuntimeError";
    this.code = code;
    this.operation = operation;
  }
}

export class LocalAIRuntime {
  constructor({ onStatus = () => {} } = {}) {
    this.onStatus = onStatus;
    this.worker = null;
    this.pendingRequests = new Map();
    this.initializationPromise = null;
    this.catalog = new ModelCatalog();
    this.runtimeReady = false;
    this.modelLoaded = false;
    this.modelId = null;
    this.activeGenerationId = null;
    this.isUnloading = false;
    this.consecutiveGpuFailures = 0;
    this.status = {
      state: "idle",
      message: "Load the local model to enable inference.",
      modelLoaded: false
    };
  }

  async getModelCatalog() {
    return this.catalog.load();
  }

  async initialize() {
    if (this.runtimeReady) return;
    if (this.initializationPromise) return this.initializationPromise;
    this.createWorker();
    this.publishStatus({
      state: "initializing",
      message: "Checking WebGPU and initializing WebLLM…"
    });
    this.initializationPromise = this.request("INITIALIZE");
    try {
      await this.initializationPromise;
    } finally {
      this.initializationPromise = null;
    }
  }

  async loadModel(modelId, options = {}) {
    if (typeof modelId !== "string" || !modelId) {
      throw new TypeError("A model ID is required.");
    }
    if (this.activeGenerationId || this.isUnloading) {
      throw new RuntimeError("Stop the current local AI operation before loading a model.", "BUSY", "LOAD_MODEL");
    }
    if (!canAttemptWebGPULoad(this.consecutiveGpuFailures)) {
      throw new RuntimeError(
        "WebGPU failed repeatedly in this page session. Further retries are stopped; choose CPU/GGUF or reload the page before a deliberate retry.",
        "GPU_RETRY_LIMIT",
        "LOAD_MODEL"
      );
    }
    await this.initialize();
    this.modelLoaded = false;
    this.modelId = null;
    this.publishStatus({
      state: "loading-model",
      message: "Preparing to download and load model files…",
      modelLoaded: false,
      modelId
    });
    const contextWindow = Number.isInteger(options.contextWindow)
      ? Math.min(8192, Math.max(512, options.contextWindow))
      : undefined;
    return this.request("LOAD_MODEL", { modelId, contextWindow });
  }

  cancelModelLoad() {
    if (!this.worker || this.status.state !== "loading-model") return false;
    this.worker.terminate();
    this.worker = null;
    this.runtimeReady = false;
    this.modelLoaded = false;
    this.modelId = null;
    this.initializationPromise = null;
    const error = new RuntimeError("The model load was cancelled.", "CANCELLED", "LOAD_MODEL");
    this.pendingRequests.forEach((request) => {
      clearTimeout(request.timeoutId);
      request.reject(error);
    });
    this.pendingRequests.clear();
    this.publishStatus({
      state: "cancelled",
      message: error.message,
      modelLoaded: false,
      modelId: null
    });
    return true;
  }

  async generate(messages, options = {}) {
    const { onToken = () => {}, maxTokens = 1024, temperature, topP, topK, repeatPenalty, frequencyPenalty, presencePenalty, stop } = options;
    if (!this.modelLoaded) {
      throw new RuntimeError("Load a model before sending a message.", "MODEL_NOT_LOADED", "GENERATE");
    }
    if (this.activeGenerationId) {
      throw new RuntimeError("A response is already being generated.", "GENERATION_IN_PROGRESS", "GENERATE");
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new TypeError("At least one chat message is required.");
    }

    const requestId = createRequestId();
    this.activeGenerationId = requestId;
    try {
      return await this.request("GENERATE", {
        messages,
        maxTokens,
        temperature,
        topP,
        topK,
        repeatPenalty,
        frequencyPenalty,
        presencePenalty,
        stop
      }, { onToken }, requestId);
    } finally {
      if (this.activeGenerationId === requestId) this.activeGenerationId = null;
    }
  }

  abortGeneration() {
    if (!this.worker || !this.activeGenerationId) return false;
    this.worker.postMessage({ type: "ABORT", requestId: this.activeGenerationId });
    this.publishStatus({
      state: "stopping-generation",
      message: "Stopping generation…",
      modelLoaded: this.modelLoaded,
      modelId: this.modelId
    });
    return true;
  }

  async unload() {
    if (!this.worker || !this.modelLoaded) return;
    if (this.activeGenerationId) {
      throw new RuntimeError("Stop generation before unloading the model.", "BUSY", "UNLOAD");
    }
    if (this.isUnloading) throw new RuntimeError("The model is already being unloaded.", "BUSY", "UNLOAD");
    this.isUnloading = true;
    try {
      await this.request("UNLOAD");
    } finally {
      this.isUnloading = false;
    }
  }

  async getCachedModelStatus(modelId) {
    if (typeof modelId !== "string" || !modelId) throw new TypeError("A model ID is required.");
    this.createWorker();
    return this.request("CACHE_STATUS", { modelId });
  }

  async removeCachedModel(modelId) {
    if (this.modelLoaded && this.modelId === modelId) {
      throw new RuntimeError("Unload this model before removing its cached files.", "MODEL_LOADED", "CACHE_REMOVE");
    }
    this.createWorker();
    return this.request("CACHE_REMOVE", { modelId });
  }

  createWorker() {
    if (this.worker) return;
    if (typeof Worker !== "function") {
      throw new RuntimeError("Web Workers are unavailable in this browser.", "WORKER_UNAVAILABLE", "INITIALIZE");
    }

    try {
      this.worker = new Worker(new URL("./inference-worker.js", import.meta.url), { type: "module" });
    } catch (error) {
      throw new RuntimeError(
        `The inference worker could not be started: ${error instanceof Error ? error.message : String(error)}`,
        "WORKER_FAILURE",
        "INITIALIZE"
      );
    }
    this.worker.addEventListener("message", (event) => this.handleMessage(event.data));
    this.worker.addEventListener("error", (event) => {
      event.preventDefault();
      this.failWorker(event.message || "The inference worker stopped unexpectedly.");
    });
    this.worker.addEventListener("messageerror", () => {
      this.failWorker("The inference worker returned a message that could not be read.");
    });
  }

  request(type, payload = {}, handlers = {}, requestId = createRequestId()) {
    if (!this.worker) throw new RuntimeError("The inference worker is not running.", "WORKER_FAILURE", type);
    return new Promise((resolve, reject) => {
      const pending = {
        resolve,
        reject,
        handlers,
        operation: type,
        timeoutMs: REQUEST_IDLE_TIMEOUTS_MS[type] ?? 60_000,
        timeoutId: null
      };
      this.pendingRequests.set(requestId, pending);
      this.refreshRequestTimeout(requestId, pending);
      try {
        this.worker.postMessage({ type, requestId, ...payload });
      } catch (error) {
        clearTimeout(pending.timeoutId);
        this.pendingRequests.delete(requestId);
        reject(new RuntimeError(
          `The ${type.toLowerCase()} request could not be sent to the inference worker.`,
          "WORKER_FAILURE",
          type
        ));
      }
    });
  }

  refreshRequestTimeout(requestId, pending) {
    clearTimeout(pending.timeoutId);
    pending.timeoutId = setTimeout(() => {
      if (this.pendingRequests.get(requestId) !== pending) return;
      this.failWorker(
        `The ${pending.operation.toLowerCase()} request made no progress for ${Math.max(1, Math.ceil(pending.timeoutMs / 1000))} seconds. The inference worker was restarted.`,
        "REQUEST_TIMEOUT",
        pending.operation
      );
    }, pending.timeoutMs);
  }

  handleMessage(message) {
    if (!message || typeof message !== "object") return;
    const pending = this.pendingRequests.get(message.requestId);
    if (pending) this.refreshRequestTimeout(message.requestId, pending);

    if (message.type === "TOKEN") {
      pending?.handlers.onToken?.(message.text);
      return;
    }

    if (message.type === "STATUS") {
      const cacheOperation = ["cache-status-ready", "cache-removed"].includes(message.status);
      if (!cacheOperation) this.updateRuntimeState(message);
      pending?.handlers.onProgress?.(message);
      if (message.complete && pending) {
        clearTimeout(pending.timeoutId);
        this.pendingRequests.delete(message.requestId);
        pending.resolve({
          status: message.status,
          modelId: message.modelId ?? this.modelId,
          ...(pending.cacheStatus ? { cached: pending.cacheStatus.cached } : {})
        });
      }
      return;
    }

    if (message.type === "CACHE_STATUS") {
      if (pending) pending.cacheStatus = message;
      pending?.handlers.onCacheStatus?.(message);
      return;
    }

    if (message.type === "ERROR") {
      const error = new RuntimeError(
        message.message || "The local AI operation failed.",
        message.code || "RUNTIME_ERROR",
        message.operation || pending?.operation || ""
      );
      if (message.operation === "LOAD_MODEL") {
        this.modelLoaded = false;
        this.modelId = null;
      }
      if ([
        "GPU_DEVICE_LOST",
        "GPU_VALIDATION_ERROR",
        "GPU_DEVICE_INITIALIZATION_FAILED",
        "GPU_BUFFER_PROBE_FAILED",
        "WEBGPU_UNAVAILABLE",
        "INSUFFICIENT_GPU_RESOURCES"
      ].includes(message.code)) this.consecutiveGpuFailures += 1;
      if ([
        "MODEL_DISPOSED",
        "GPU_DEVICE_LOST",
        "GPU_VALIDATION_ERROR",
        "GPU_DEVICE_INITIALIZATION_FAILED",
        "GPU_BUFFER_PROBE_FAILED",
        "INSUFFICIENT_GPU_RESOURCES"
      ].includes(message.code)) {
        this.worker?.terminate();
        this.worker = null;
        this.runtimeReady = false;
        this.modelLoaded = false;
        this.modelId = null;
      }
      if (!["CACHE_STATUS", "CACHE_REMOVE"].includes(error.operation)) {
        this.publishStatus({
          state: "error",
          message: error.message,
          errorCode: error.code,
          operation: error.operation,
          modelLoaded: this.modelLoaded,
          modelId: message.modelId ?? this.modelId
        });
      }
      if (pending) {
        clearTimeout(pending.timeoutId);
        this.pendingRequests.delete(message.requestId);
        pending.reject(error);
      }
    }
  }

  updateRuntimeState(message) {
    if (message.status === "runtime-ready" || message.status === "model-ready") this.runtimeReady = true;
    if (message.status === "model-ready") {
      this.consecutiveGpuFailures = 0;
      this.modelLoaded = true;
      this.modelId = message.modelId ?? this.modelId;
    } else if (["loading-model", "runtime-ready", "unloaded"].includes(message.status)) {
      this.modelLoaded = false;
      if (message.status !== "loading-model") this.modelId = null;
    } else if (message.status === "generation-cancelled") {
      this.modelLoaded = true;
    }

    this.publishStatus({
      state: message.status,
      message: message.message || message.status,
      progress: Number.isFinite(message.progress) ? message.progress : null,
      modelLoaded: this.modelLoaded,
      modelId: message.modelId ?? this.modelId
    });
  }

  publishStatus(status) {
    this.status = { ...this.status, ...status };
    this.onStatus(this.status);
  }

  failWorker(message, code = "WORKER_FAILURE", operation = "WORKER") {
    const failedModelId = this.modelId;
    this.worker?.terminate();
    this.worker = null;
    this.runtimeReady = false;
    this.modelLoaded = false;
    this.modelId = null;
    const error = new RuntimeError(message, code, operation);
    console.error(JSON.stringify({
      type: "local-ai-worker-failure",
      timestamp: new Date().toISOString(),
      operation,
      code,
      modelId: failedModelId,
      message
    }));
    this.publishStatus({
      state: "error",
      message: error.message,
      errorCode: error.code,
      operation: error.operation,
      modelLoaded: false,
      modelId: null
    });
    this.pendingRequests.forEach((request) => {
      clearTimeout(request.timeoutId);
      request.reject(error);
    });
    this.pendingRequests.clear();
  }
}
