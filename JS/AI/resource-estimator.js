export const PERFORMANCE_MODES = Object.freeze({
  ECO: "eco",
  BALANCED: "balanced",
  PERFORMANCE: "performance"
});

export function detectDeviceTier(navigatorObject = globalThis.navigator) {
  const memory = Number(navigatorObject?.deviceMemory);
  if (Number.isFinite(memory) && memory >= 16) return "high";
  if (Number.isFinite(memory) && memory >= 8) return "desktop";
  if (Number.isFinite(memory) && memory >= 4) return "mid";
  if (Number.isFinite(memory)) return "low";
  return "unknown";
}

export function createResourcePlan({
  model = null,
  mode = PERFORMANCE_MODES.BALANCED,
  navigatorObject = globalThis.navigator
} = {}) {
  const normalizedMode = Object.values(PERFORMANCE_MODES).includes(mode) ? mode : PERFORMANCE_MODES.BALANCED;
  const deviceTier = detectDeviceTier(navigatorObject);
  const contextWindow = normalizedMode === PERFORMANCE_MODES.ECO
    ? 2048
    : normalizedMode === PERFORMANCE_MODES.PERFORMANCE
      ? 8192
      : 4096;
  const catalogContext = Number(model?.configuration?.contextWindow);
  const safeContextWindow = Number.isInteger(catalogContext)
    ? Math.min(contextWindow, catalogContext)
    : contextWindow;
  const parameterBytes = Number.isFinite(model?.estimatedVramMb)
    ? model.estimatedVramMb * 1024 * 1024
    : null;
  const kvCacheBytes = safeContextWindow * 4096;
  const estimatedRuntimeBytes = 128 * 1024 * 1024;
  const estimatedTotalBytes = parameterBytes === null
    ? null
    : parameterBytes + kvCacheBytes + estimatedRuntimeBytes;

  return {
    mode: normalizedMode,
    deviceTier,
    contextWindow: safeContextWindow,
    kvCacheBytes,
    estimatedTotalBytes,
    estimatedVramMb: Number.isFinite(model?.estimatedVramMb) ? model.estimatedVramMb : null,
    threads: normalizedMode === PERFORMANCE_MODES.PERFORMANCE ? 8 : 4,
    recommendation: deviceTier === "low"
      ? "Use ECO mode and a 1B model. Do not load larger models when memory is tight."
      : "The fit estimate is advisory; browser and GPU limits can still reject a model."
  };
}

export function assessModelFit(plan, capabilities = {}) {
  if (!plan) return { safe: false, reason: "A resource plan is required." };
  if (capabilities.workerSupported === false) {
    return { safe: false, reason: "Web Workers are unavailable in this browser." };
  }
  if (capabilities.secureContext === false) {
    return { safe: false, reason: "A secure context is required for local inference." };
  }
  if (plan.deviceTier === "low" && plan.mode === PERFORMANCE_MODES.PERFORMANCE) {
    return {
      safe: true,
      requiresConfirmation: true,
      reason: "PERFORMANCE mode is not recommended for a browser reporting low device memory. Browser memory values are approximate and do not report free RAM/VRAM."
    };
  }
  if (plan.deviceTier === "low" && plan.estimatedVramMb !== null && plan.estimatedVramMb > 700) {
    return {
      safe: true,
      requiresConfirmation: true,
      reason: `The catalog publishes a ${Math.round(plan.estimatedVramMb)} MB VRAM estimate for this model, while the browser reports a low-memory device tier. This is not a measurement of free memory or a compatibility guarantee.`
    };
  }
  return { safe: true, reason: plan.recommendation };
}

export function estimateGGUFMemory(validation, contextWindow = 4096) {
  const weightsBytes = Number.isFinite(validation?.totalBytes) && validation.totalBytes > 0
    ? validation.totalBytes
    : null;
  const metadata = validation?.architectureMetadata ?? {};
  const layers = metadata.block_count;
  const embeddingLength = metadata.embedding_length;
  const attentionHeads = metadata.attention?.head_count;
  const keyValueHeads = metadata.attention?.head_count_kv || attentionHeads;
  const headSize = Number.isFinite(embeddingLength) && Number.isFinite(attentionHeads)
    && attentionHeads > 0 && embeddingLength % attentionHeads === 0
    ? embeddingLength / attentionHeads
    : null;
  const kvCacheBytes = Number.isFinite(layers) && Number.isFinite(keyValueHeads)
    && Number.isFinite(headSize) && keyValueHeads > 0 && headSize > 0
    ? Math.ceil(contextWindow) * layers * keyValueHeads * headSize * 4
    : null;
  return {
    weightsBytes,
    kvCacheBytes,
    estimatedMinimumBytes: weightsBytes !== null && kvCacheBytes !== null
      ? weightsBytes + kvCacheBytes
      : null,
    note: kvCacheBytes === null
      ? "GGUF metadata did not expose enough architecture fields to estimate KV cache. The model file size alone is not a RAM requirement."
      : "Minimum estimate = model file bytes + FP16 KV cache. Runtime overhead, allocator fragmentation, and device-shared memory are not included."
  };
}
