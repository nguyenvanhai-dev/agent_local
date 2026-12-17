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
    return { safe: false, reason: "PERFORMANCE mode is not recommended on low-memory devices." };
  }
  if (plan.deviceTier === "low" && plan.estimatedVramMb !== null && plan.estimatedVramMb > 700) {
    return {
      safe: false,
      reason: "This model's published VRAM estimate is too high for the detected low-memory tier. Choose a smaller model or use a more capable device."
    };
  }
  return { safe: true, reason: plan.recommendation };
}
