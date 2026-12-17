import { classifyGpuFailure } from "./gpu-error-classifier.js";
import { inspectWebGPUCompatibility, probeWebGPUAdapter } from "./webgpu-compatibility.js";
import { getModelRequestOverrides } from "./generation-config.js";

const WEBLLM_MODULE_URL = "https://esm.run/@mlc-ai/web-llm@0.2.89";
let webLLM;
let engine;
let currentModelId = null;
let activeGeneration = null;
let modelLoadRequestId = null;
let loadingModelId = null;
let initializing = null;
let loadingModel = false;
let unloadingModel = false;
let activeGPUCompatibility = null;
let activeGPUProbe = null;

class WorkerRuntimeError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "WorkerRuntimeError";
    this.code = code;
  }
}

function sendStatus(requestId, status, message, options = {}) {
  self.postMessage({
    type: "STATUS",
    requestId,
    status,
    message,
    complete: options.complete === true,
    ...(Number.isFinite(options.progress) ? { progress: options.progress } : {}),
    ...(options.modelId ? { modelId: options.modelId } : {})
  });
}

function describeError(error, operation) {
  if (error instanceof WorkerRuntimeError) return { code: error.code, detail: error.message };
  const detail = error instanceof Error ? error.message : String(error);
  const gpuCode = classifyGpuFailure(error);
  if (gpuCode) return { code: gpuCode, detail };
  if (/already been disposed|object.{0,30}disposed|disposed.{0,30}object/i.test(detail)) {
    return { code: "MODEL_DISPOSED", detail };
  }
  if (/webgpu|gpu adapter|requestadapter/i.test(detail)) {
    return { code: "WEBGPU_UNAVAILABLE", detail };
  }
  if (/failed to fetch|network|download|connection|cors|http [45]\d\d/i.test(detail)) {
    return { code: "NETWORK_ERROR", detail };
  }
  if (operation === "UNLOAD") return { code: "UNLOAD_FAILED", detail };
  if (operation === "INITIALIZE") return { code: "RUNTIME_INITIALIZATION_FAILED", detail };
  if (operation === "LOAD_MODEL") return { code: "MODEL_INITIALIZATION_FAILED", detail };
  return { code: "GENERATION_FAILED", detail };
}

function sendError(requestId, operation, error) {
  const { code, detail } = describeError(error, operation);
  console.error(JSON.stringify({
    type: "local-ai-runtime-error",
    timestamp: new Date().toISOString(),
    requestId,
    operation,
    code,
    name: error instanceof Error ? error.name : "Error",
    detail,
    modelId: currentModelId ?? loadingModelId,
    gpu: activeGPUProbe
  }));
  const androidGPUMessage = activeGPUCompatibility?.android
    ? "Some Android Qualcomm/Adreno browser and driver combinations have reported this compatibility issue; it does not diagnose hardware damage. To continue on CPU, load a compatible GGUF model with the WASM runtime."
    : "This browser/runtime device-loss error alone does not establish physical GPU damage. To continue on CPU, load a compatible GGUF model with the WASM runtime.";
  const messages = {
    WEBGPU_UNAVAILABLE: "WebGPU is unavailable in this browser or no compatible adapter was provided. This is a browser capability result, not evidence that the GPU is damaged. Load a compatible GGUF model with the WASM runtime to use the CPU.",
    GPU_DEVICE_INITIALIZATION_FAILED: `The WebGPU adapter could not create a usable device: ${detail}`,
    GPU_BUFFER_PROBE_FAILED: `The WebGPU device could not allocate or submit a small validation buffer: ${detail}`,
    INSUFFICIENT_GPU_RESOURCES: "The GPU could not allocate enough resources for this model. Close other GPU-heavy tabs and retry, or load a compatible GGUF model with the WASM runtime to use the CPU.",
    NETWORK_ERROR: "WebLLM or model files could not be downloaded. Check your connection and try again.",
    MODEL_DISPOSED: "The browser released the model's WebGPU resources during inference. Retry with fewer GPU-heavy tabs, or load a compatible GGUF model with the WASM runtime to use the CPU.",
    GPU_DEVICE_LOST: `WebLLM's WebGPU device or buffer became invalid during inference. ${androidGPUMessage}`,
    RUNTIME_INITIALIZATION_FAILED: `WebLLM could not initialize: ${detail}`,
    MODEL_INITIALIZATION_FAILED: `The model could not be initialized: ${detail}`,
    GENERATION_FAILED: `Local response generation failed: ${detail}`
  };
  self.postMessage({
    type: "ERROR",
    requestId,
    operation,
    code,
    message: messages[code] || detail,
    modelId: currentModelId ?? loadingModelId ?? undefined
  });
}

async function initialize(requestId) {
  if (unloadingModel) throw new WorkerRuntimeError("Wait for the current model operation to finish.", "BUSY");
  if (engine) {
    sendStatus(requestId, currentModelId ? "model-ready" : "runtime-ready",
      currentModelId ? "The local model is ready." : "WebLLM is ready. Load the model to begin.",
      { complete: true, modelId: currentModelId });
    return;
  }
  if (initializing) {
    await initializing;
    sendStatus(requestId, "runtime-ready", "WebLLM is ready. Load the model to begin.", { complete: true });
    return;
  }

  initializing = (async () => {
    if (self.isSecureContext === false) {
      throw new WorkerRuntimeError("A secure context is required for WebGPU.", "WEBGPU_UNAVAILABLE");
    }
    const gpu = self.navigator?.gpu;
    if (typeof gpu?.requestAdapter !== "function") {
      throw new WorkerRuntimeError("This browser does not expose the WebGPU adapter API.", "WEBGPU_UNAVAILABLE");
    }
    let adapter;
    try {
      adapter = await gpu.requestAdapter();
    } catch (error) {
      throw new WorkerRuntimeError(
        error instanceof Error ? error.message : "The GPU adapter request failed.",
        "WEBGPU_UNAVAILABLE"
      );
    }
    if (!adapter) throw new WorkerRuntimeError("The browser did not provide a GPU adapter.", "WEBGPU_UNAVAILABLE");
    activeGPUCompatibility = inspectWebGPUCompatibility(adapter, self.navigator?.userAgent ?? "");
    try {
      activeGPUProbe = await probeWebGPUAdapter(adapter);
    } catch (error) {
      activeGPUProbe = {
        ...(error?.diagnostics ?? {}),
        bufferProbePassed: false
      };
      throw new WorkerRuntimeError(
        error instanceof Error ? error.message : "The WebGPU device capability probe failed.",
        error?.code || "GPU_BUFFER_PROBE_FAILED"
      );
    }
    console.info(JSON.stringify({
      type: "local-ai-webgpu-probe",
      timestamp: new Date().toISOString(),
      ...activeGPUProbe,
      ...activeGPUCompatibility
    }));
    const compatibilityNotice = activeGPUCompatibility.knownDeviceLossRisk
      ? "Compatibility notice: some Android Qualcomm/Adreno devices have reported WebGPU device loss. This device is not blocked; inference will be attempted. "
      : "";
    sendStatus(requestId, "initializing", `${compatibilityNotice}Loading the pinned WebLLM runtime…`);
    webLLM = await import(WEBLLM_MODULE_URL);
    engine = new webLLM.MLCEngine({
      logLevel: "WARN",
      initProgressCallback: (report) => {
        if (modelLoadRequestId) {
          sendStatus(
            modelLoadRequestId,
            "loading-model",
            report.text || "Loading model files…",
            { progress: report.progress, modelId: currentModelId || undefined }
          );
        }
      }
    });
    try {
      const [maxStorageBufferBindingSize, vendor] = await Promise.all([
        engine.getMaxStorageBufferBindingSize(),
        engine.getGPUVendor()
      ]);
      activeGPUProbe = {
        ...activeGPUProbe,
        webLLMMaxStorageBufferBindingSize: maxStorageBufferBindingSize,
        webLLMVendor: vendor
      };
      console.info(JSON.stringify({
        type: "local-ai-webllm-device",
        timestamp: new Date().toISOString(),
        ...activeGPUProbe
      }));
    } catch (error) {
      console.warn(JSON.stringify({
        type: "local-ai-webllm-device-info-unavailable",
        timestamp: new Date().toISOString(),
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  })();

  try {
    await initializing;
    const compatibilityNotice = activeGPUCompatibility?.knownDeviceLossRisk
      ? "Compatibility notice: Android Qualcomm/Adreno WebGPU may be unstable on some browser/driver combinations. "
      : "";
    sendStatus(requestId, "runtime-ready", `${compatibilityNotice}WebLLM is ready. Load the model to begin.`, { complete: true });
  } finally {
    initializing = null;
  }
}

async function getWebLLMModule() {
  webLLM ??= await import(WEBLLM_MODULE_URL);
  return webLLM;
}

async function loadModel(requestId, modelId, contextWindow) {
  if (!engine) throw new WorkerRuntimeError("Initialize WebLLM before loading a model.", "RUNTIME_NOT_INITIALIZED");
  if (loadingModel || unloadingModel || activeGeneration) {
    throw new WorkerRuntimeError("Another local AI operation is already in progress.", "BUSY");
  }
  loadingModel = true;
  modelLoadRequestId = requestId;
  loadingModelId = modelId;
  currentModelId = null;
  const compatibilityNotice = activeGPUCompatibility?.knownDeviceLossRisk
    ? "Android Qualcomm/Adreno compatibility warning; continuing with WebGPU. "
    : "";
  sendStatus(requestId, "loading-model", `${compatibilityNotice}Downloading model files from Hugging Face and initializing WebGPU…`, { modelId });
  try {
    const chatOptions = Number.isInteger(contextWindow) ? { context_window_size: contextWindow } : undefined;
    await engine.reload(modelId, chatOptions);
    currentModelId = modelId;
    sendStatus(requestId, "model-ready", `${compatibilityNotice}Model ready. Responses are generated on this device.`, {
      complete: true,
      modelId
    });
  } catch (error) {
    currentModelId = null;
    throw error;
  } finally {
    modelLoadRequestId = null;
    loadingModelId = null;
    loadingModel = false;
  }
}

async function generate(requestId, messages, options = {}) {
  if (!engine || !currentModelId) {
    throw new WorkerRuntimeError("Load a model before generating a response.", "MODEL_NOT_LOADED");
  }
  if (loadingModel || unloadingModel || activeGeneration) {
    throw new WorkerRuntimeError("Another local AI operation is already in progress.", "BUSY");
  }
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new WorkerRuntimeError("At least one chat message is required.", "INVALID_MESSAGES");
  }

  const generation = { requestId, aborted: false };
  activeGeneration = generation;
  sendStatus(requestId, "generating", "Generating a response locally…", { modelId: currentModelId });
  try {
    const stream = await engine.chat.completions.create({
      messages,
      stream: true,
      max_tokens: Number.isInteger(options.maxTokens) && options.maxTokens > 0 ? options.maxTokens : 1024,
      temperature: Number.isFinite(options.temperature) ? options.temperature : 0.7,
      top_p: Number.isFinite(options.topP) ? options.topP : 0.9,
      top_k: Number.isFinite(options.topK) ? options.topK : 40,
      repetition_penalty: Number.isFinite(options.repeatPenalty) ? options.repeatPenalty : 1.08,
      frequency_penalty: Number.isFinite(options.frequencyPenalty) ? options.frequencyPenalty : 0,
      presence_penalty: Number.isFinite(options.presencePenalty) ? options.presencePenalty : 0,
      stop: Array.isArray(options.stop) ? options.stop : undefined,
      ...getModelRequestOverrides(currentModelId)
    });
    for await (const chunk of stream) {
      const text = chunk.choices?.[0]?.delta?.content;
      if (!generation.aborted && typeof text === "string" && text) {
        self.postMessage({ type: "TOKEN", requestId, text });
      }
    }
    sendStatus(
      requestId,
      generation.aborted ? "generation-cancelled" : "model-ready",
      generation.aborted ? "Generation stopped." : "Response complete.",
      { complete: true, modelId: currentModelId }
    );
  } catch (error) {
    if (generation.aborted) {
      sendStatus(requestId, "generation-cancelled", "Generation stopped.", {
        complete: true,
        modelId: currentModelId
      });
    } else {
      throw error;
    }
  } finally {
    activeGeneration = null;
  }
}

async function unload(requestId) {
  if (activeGeneration || loadingModel || unloadingModel) {
    throw new WorkerRuntimeError("Stop the current operation before unloading the model.", "BUSY");
  }
  unloadingModel = true;
  sendStatus(requestId, "unloading", "Releasing model resources…");
  try {
    if (engine && currentModelId) await engine.unload();
    currentModelId = null;
    sendStatus(requestId, "unloaded", "Model resources released.", { complete: true });
  } finally {
    unloadingModel = false;
  }
}

async function getCacheStatus(requestId, modelId) {
  const module = await getWebLLMModule();
  const cached = await module.hasModelInCache(modelId);
  self.postMessage({ type: "CACHE_STATUS", requestId, modelId, cached });
  sendStatus(requestId, "cache-status-ready", cached ? "Cached model files are available." : "No cached model files were found.", {
    complete: true,
    modelId
  });
}

async function removeCachedModel(requestId, modelId) {
  if (currentModelId === modelId) {
    throw new WorkerRuntimeError("Unload this model before removing its cached files.", "MODEL_LOADED");
  }
  const module = await getWebLLMModule();
  await module.deleteModelAllInfoInCache(modelId);
  sendStatus(requestId, "cache-removed", "Cached WebLLM model files removed.", { complete: true, modelId });
}

self.addEventListener("message", (event) => {
  const message = event.data;
  if (!message || typeof message !== "object" || typeof message.type !== "string") return;
  const { type, requestId } = message;

  const operation = async () => {
    switch (type) {
      case "INITIALIZE":
        await initialize(requestId);
        break;
      case "LOAD_MODEL":
        await loadModel(requestId, message.modelId, message.contextWindow);
        break;
      case "GENERATE":
        await generate(requestId, message.messages, message);
        break;
      case "ABORT":
        if (activeGeneration && activeGeneration.requestId === requestId) {
          activeGeneration.aborted = true;
          engine.interruptGenerate();
          sendStatus(requestId, "stopping-generation", "Stopping generation…", { modelId: currentModelId });
        }
        break;
      case "UNLOAD":
        await unload(requestId);
        break;
      case "CACHE_STATUS":
        await getCacheStatus(requestId, message.modelId);
        break;
      case "CACHE_REMOVE":
        await removeCachedModel(requestId, message.modelId);
        break;
      default:
        throw new WorkerRuntimeError(`Unsupported inference worker operation: ${type}`, "UNKNOWN_OPERATION");
    }
  };

  operation().catch((error) => sendError(requestId, type, error));
});
