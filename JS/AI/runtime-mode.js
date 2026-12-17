export const RUNTIME_MODES = Object.freeze({
  AUTO: "auto",
  GPU: "gpu",
  CPU: "cpu"
});

export function normalizeRuntimeMode(mode) {
  return Object.values(RUNTIME_MODES).includes(mode) ? mode : RUNTIME_MODES.AUTO;
}

export function chooseRuntime(mode, {
  webGPUAvailable = false,
  ggufModelAvailable = false
} = {}) {
  const preference = normalizeRuntimeMode(mode);
  if (preference === RUNTIME_MODES.GPU) {
    return webGPUAvailable
      ? { runtime: "webllm", reason: "WebGPU was explicitly requested." }
      : { runtime: null, reason: "GPU mode requires a browser-provided WebGPU adapter." };
  }
  if (preference === RUNTIME_MODES.CPU) {
    return ggufModelAvailable
      ? { runtime: "gguf", reason: "A validated GGUF model is available for CPU/WASM." }
      : { runtime: null, reason: "CPU mode requires a compatible GGUF model; WebLLM weights cannot run in this runtime." };
  }
  if (webGPUAvailable) {
    return { runtime: "webllm", reason: "WebGPU is available; AUTO will try the selected WebLLM model." };
  }
  if (ggufModelAvailable) {
    return { runtime: "gguf", reason: "WebGPU is unavailable; AUTO can use the available GGUF/WASM model." };
  }
  return { runtime: null, reason: "No usable runtime/model pair is available. Select a WebLLM model or import GGUF." };
}

export const MAX_CONSECUTIVE_GPU_FAILURES = 2;

export function canAttemptWebGPULoad(consecutiveGpuFailures) {
  return Number.isInteger(consecutiveGpuFailures)
    && consecutiveGpuFailures < MAX_CONSECUTIVE_GPU_FAILURES;
}
