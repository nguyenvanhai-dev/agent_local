import { APP_CONFIG } from "./config.js";
import { initializeEvents } from "./events.js";
import { initializeRouter } from "./router.js";
import { chatController } from "./Chat/chat-controller.js";
import { detectDeviceCapabilities, detectWebGPU, formatBytes } from "./AI/device-capability.js";
import { inspectWebGPUCompatibility } from "./AI/webgpu-compatibility.js";
import { LocalAIRuntime } from "./AI/runtime.js";
import { GGUFLocalRuntime } from "./AI/gguf-runtime.js";
import { ModelCatalog } from "./AI/model-catalog.js";
import { LocalDatabase } from "./Storage/local-database.js";
import { createResourcePlan, assessModelFit, estimateGGUFMemory, PERFORMANCE_MODES } from "./AI/resource-estimator.js";
import { MemoryManager } from "./Memory/memory-manager.js";
import { normalizeGenerationConfig } from "./AI/generation-config.js";
import { KnowledgeManager } from "./Knowledge/knowledge-manager.js";
import { exportJsonl } from "./FineTuning/dataset-builder.js";
import { validateGGUFFiles } from "./AI/gguf-validator.js";
import { downloadGGUF, removeStagedGGUF } from "./AI/gguf-downloader.js";
import { ModelStorage } from "./AI/model-storage.js";
import { chooseRuntime, normalizeRuntimeMode } from "./AI/runtime-mode.js";

const state = {
  theme: window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light",
  capabilitiesChecked: false,
  loadingModel: false,
  activeRuntime: null,
  hfRepository: null,
  selectedWebLLMModel: null,
  catalogModels: [],
  saveTimer: null,
  performanceMode: PERFORMANCE_MODES.BALANCED,
  contextWindow: 4096,
  cpuThreads: 4,
  languageMode: "auto",
  fixedLanguage: "vi-VN",
  reasoningMode: true,
  runtimeMode: "auto",
  downloadController: null,
  autoFallbackPromise: null,
  activeInstalledModelId: null
};

const elements = {
  settingsDialog: document.querySelector("#settingsDialog"),
  themeButton: document.querySelector("#themeButton"),
  checkCapabilitiesButton: document.querySelector("#checkCapabilitiesButton"),
  capabilityWarnings: document.querySelector("#capabilityWarnings"),
  adapterDetails: document.querySelector("#adapterDetails"),
  modelButtonLabel: document.querySelector("#modelButtonLabel"),
  modelIndicator: document.querySelector(".model-indicator"),
  modelPanelTitle: document.querySelector("#modelPanelTitle"),
  modelStatus: document.querySelector("#modelStatus"),
  modelProgress: document.querySelector("#modelProgress"),
  loadModelButton: document.querySelector("#loadModelButton"),
  unloadModelButton: document.querySelector("#unloadModelButton"),
  cancelModelLoadButton: document.querySelector("#cancelModelLoadButton"),
  deleteWebllmCacheButton: document.querySelector("#deleteWebllmCacheButton"),
  composerCaption: document.querySelector("#composerCaption"),
  networkIndicator: document.querySelector("#networkIndicator"),
  networkIndicatorLabel: document.querySelector("#networkIndicatorLabel"),
  appNotification: document.querySelector("#appNotification"),
  localStorageStatus: document.querySelector("#localStorageStatus"),
  memoryStatus: document.querySelector("#memoryStatus"),
  memoryEnabledInput: document.querySelector("#memoryEnabledInput"),
  memoryInput: document.querySelector("#memoryInput"),
  addMemoryButton: document.querySelector("#addMemoryButton"),
  clearMemoriesButton: document.querySelector("#clearMemoriesButton"),
  memoryList: document.querySelector("#memoryList"),
  performanceModeSelect: document.querySelector("#performanceModeSelect"),
  runtimeModeSelect: document.querySelector("#runtimeModeSelect"),
  contextWindowSelect: document.querySelector("#contextWindowSelect"),
  cpuThreadsInput: document.querySelector("#cpuThreadsInput"),
  activeRuntimeSummary: document.querySelector("#activeRuntimeSummary"),
  cpuRuntimeRole: document.querySelector("#cpuRuntimeRole"),
  gpuRuntimeRole: document.querySelector("#gpuRuntimeRole"),
  cpuUsagePercent: document.querySelector("#cpuUsagePercent"),
  gpuUsagePercent: document.querySelector("#gpuUsagePercent"),
  openCpuRuntimeButton: document.querySelector("#openCpuRuntimeButton"),
  switchToCpuButton: document.querySelector("#switchToCpuButton"),
  cpuFallbackNotice: document.querySelector("#cpuFallbackNotice"),
  temperatureInput: document.querySelector("#temperatureInput"),
  topPInput: document.querySelector("#topPInput"),
  topKInput: document.querySelector("#topKInput"),
  contextLimitInput: document.querySelector("#contextLimitInput"),
  knowledgeFileInput: document.querySelector("#knowledgeFileInput"),
  importKnowledgeButton: document.querySelector("#importKnowledgeButton"),
  knowledgeStatus: document.querySelector("#knowledgeStatus"),
  exportDatasetButton: document.querySelector("#exportDatasetButton"),
  languageModeSelect: document.querySelector("#languageModeSelect"),
  fixedLanguageSelect: document.querySelector("#fixedLanguageSelect"),
  reasoningModeInput: document.querySelector("#reasoningModeInput"),
  settingsStorageUsage: document.querySelector("#settingsStorageUsage"),
  settingsStorageQuota: document.querySelector("#settingsStorageQuota"),
  exportConversationsButton: document.querySelector("#exportConversationsButton"),
  importConversationsButton: document.querySelector("#importConversationsButton"),
  importConversationsInput: document.querySelector("#importConversationsInput"),
  requestPersistentStorageButton: document.querySelector("#requestPersistentStorageButton"),
  clearLocalDataButton: document.querySelector("#clearLocalDataButton"),
  modelSearchInput: document.querySelector("#modelSearchInput"),
  webllmModelSelect: document.querySelector("#webllmModelSelect"),
  modelDescription: document.querySelector("#modelDescription"),
  ggufFilesInput: document.querySelector("#ggufFilesInput"),
  loadLocalGgufButton: document.querySelector("#loadLocalGgufButton"),
  huggingFaceModelForm: document.querySelector("#huggingFaceModelForm"),
  huggingFaceRepoInput: document.querySelector("#huggingFaceRepoInput"),
  findHuggingFaceModelButton: document.querySelector("#findHuggingFaceModelButton"),
  huggingFaceModelStatus: document.querySelector("#huggingFaceModelStatus"),
  huggingFaceFileLabel: document.querySelector("#huggingFaceFileLabel"),
  huggingFaceGgufSelect: document.querySelector("#huggingFaceGgufSelect"),
  loadHuggingFaceModelButton: document.querySelector("#loadHuggingFaceModelButton"),
  refreshModelCacheButton: document.querySelector("#refreshModelCacheButton"),
  cachedModelList: document.querySelector("#cachedModelList"),
  directGgufDownloadForm: document.querySelector("#directGgufDownloadForm"),
  directGgufUrlInput: document.querySelector("#directGgufUrlInput"),
  ggufChecksumInput: document.querySelector("#ggufChecksumInput"),
  ggufDownloadStatus: document.querySelector("#ggufDownloadStatus"),
  ggufDownloadProgress: document.querySelector("#ggufDownloadProgress"),
  cancelGgufDownloadButton: document.querySelector("#cancelGgufDownloadButton"),
  downloadGgufButton: document.querySelector("#downloadGgufButton"),
  installedGgufList: document.querySelector("#installedGgufList"),
  refreshInstalledModelsButton: document.querySelector("#refreshInstalledModelsButton")
};

function setTheme(theme) {
  state.theme = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = state.theme;
  document.querySelector('meta[name="theme-color"]').content =
    state.theme === "dark" ? "#171a1d" : "#f6f7f8";
  elements.themeButton.setAttribute(
    "aria-label",
    state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
  );
  elements.themeButton.title = state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
  document.querySelectorAll("[data-theme-choice]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.themeChoice === state.theme));
  });
  if (typeof localDatabase !== "undefined") {
    localDatabase.putSetting("theme", state.theme).catch(() => {});
  }
}

function confirmModelFit(plan, capabilities, ggufValidation = null) {
  const fit = assessModelFit(plan, capabilities);
  if (!fit.safe) throw new Error(fit.reason);
  const warnings = fit.requiresConfirmation ? [fit.reason] : [];
  const estimate = ggufValidation ? estimateGGUFMemory(ggufValidation, plan.contextWindow) : null;
  const reportedMemory = Number(navigator.deviceMemory);
  if (
    estimate
    && estimate.estimatedMinimumBytes !== null
    && Number.isFinite(reportedMemory)
    && estimate.estimatedMinimumBytes > reportedMemory * 1024 ** 3
  ) {
    warnings.push("The estimated model-file plus KV-cache minimum exceeds the browser's approximate total device-memory report. This is not a measurement of free RAM/VRAM and omits runtime overhead.");
  }
  if (warnings.length && !window.confirm(`${warnings.join("\n\n")}\n\nContinue loading?`)) {
    throw new Error("Model loading was cancelled after the resource warning.");
  }
  return estimate;
}

function handleRoute(route) {
  if (route === "settings" && !elements.settingsDialog.open) {
    elements.settingsDialog.showModal();
  } else if (route !== "settings" && elements.settingsDialog.open) {
    elements.settingsDialog.close();
  }
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register(APP_CONFIG.serviceWorkerPath, { scope: "./" })
    .then((registration) => {
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            showNotification("A new VwuAI release is ready. Reload to update.");
          }
        });
      });
    })
    .catch((error) => {
      console.error("Service worker registration failed:", error);
      showNotification("Offline application support could not be enabled.");
    });
}

function renderInferenceReadiness() {
  if (!state.capabilitiesChecked) return;
  const activeRuntime = state.activeRuntime;
  const runtimeStatus = activeRuntime?.status ?? runtime.status;
  if (activeRuntime?.modelLoaded) {
    setCapabilityValue("inferenceStatus", "Ready — model loaded for on-device inference", "available");
  } else if (runtimeStatus.state === "error") {
    setCapabilityValue("inferenceStatus", `Not ready — ${runtimeStatus.message}`, "limited");
  } else {
    setCapabilityValue("inferenceStatus", "Not ready — load a model from the model manager", "limited");
  }
}

function renderRuntimeMonitor(status = state.activeRuntime?.status) {
  const activeRuntime = state.activeRuntime;
  const isWebLLM = activeRuntime === runtime;
  const isGGUF = activeRuntime === ggufRuntime;
  const runtimeName = isWebLLM ? "WebLLM" : isGGUF ? "GGUF/WASM" : "None";
  const runtimeState = status?.state ?? "idle";
  const modelState = status?.modelLoaded
    ? runtimeState === "generating" ? "generating" : "model loaded"
    : runtimeState === "idle" ? "not loaded" : runtimeState;
  elements.activeRuntimeSummary.textContent = `${runtimeName} · ${modelState}`;
  elements.cpuRuntimeRole.textContent = isGGUF
    ? "WASM inference on CPU"
    : isWebLLM
      ? "Runtime and browser coordination"
      : "No active inference";
  elements.gpuRuntimeRole.textContent = isWebLLM
    ? "WebGPU model inference"
    : isGGUF
      ? "Not used by this runtime"
      : "No active inference";
  elements.cpuUsagePercent.textContent = "—%";
  elements.gpuUsagePercent.textContent = "—%";
}

function renderRuntimeStatus(status) {
  renderRuntimeMonitor(status);
  const canFallbackToCpu = state.activeRuntime === runtime
    && status.state === "error"
    && [
      "GPU_DEVICE_LOST",
      "GPU_VALIDATION_ERROR",
      "GPU_DEVICE_INITIALIZATION_FAILED",
      "GPU_BUFFER_PROBE_FAILED",
      "WEBGPU_UNAVAILABLE",
      "INSUFFICIENT_GPU_RESOURCES",
      "MODEL_DISPOSED"
    ].includes(status.errorCode);
  elements.switchToCpuButton.hidden = !canFallbackToCpu;
  elements.cpuFallbackNotice.hidden = !canFallbackToCpu;
  elements.modelStatus.textContent = status.message;
  elements.modelIndicator.dataset.state = status.modelLoaded
    ? "ready"
    : status.state === "error"
      ? "error"
      : "idle";
  const activeModel = status.modelId
    ? state.catalogModels.find((model) => model.id === status.modelId)
    : null;
  elements.modelButtonLabel.textContent = activeModel?.name
    ?? (status.modelLoaded ? status.modelId?.replace(/^(?:local|hf):/, "") : state.selectedWebLLMModel?.name)
    ?? "Choose model";
  elements.loadModelButton.hidden = status.modelLoaded;
  elements.unloadModelButton.hidden = !status.modelLoaded;
  const loading = state.loadingModel || [
    "initializing",
    "loading-model",
    "initializing-gguf-runtime",
    "downloading-gguf",
    "loading-gguf"
  ].includes(status.state);
  const canCancel = state.activeRuntime === runtime
    ? status.state === "loading-model"
    : ["downloading-gguf", "generating"].includes(status.state);
  elements.loadModelButton.disabled = loading || ["generating", "unloading"].includes(status.state);
  elements.unloadModelButton.disabled = ["generating", "stopping-generation", "unloading"].includes(status.state);
  elements.cancelModelLoadButton.hidden = !canCancel;
  elements.cancelModelLoadButton.disabled = !canCancel;
  elements.deleteWebllmCacheButton.hidden = !status.modelLoaded || state.activeRuntime !== runtime;
  elements.deleteWebllmCacheButton.textContent = status.modelLoaded
    ? "Unload and remove WebLLM cache"
    : "Remove cached model";

  if (["loading-model", "downloading-gguf"].includes(status.state)) {
    elements.modelProgress.hidden = false;
    if (Number.isFinite(status.progress)) elements.modelProgress.value = status.progress;
    else elements.modelProgress.removeAttribute("value");
  } else {
    elements.modelProgress.hidden = true;
    elements.modelProgress.value = 0;
  }

  if (status.modelLoaded) {
    elements.composerCaption.textContent = status.state === "generating" || status.state === "stopping-generation"
      ? "Generating locally. Use Stop to cancel."
      : "The model and conversation processing stay in this browser. Messages are kept for this page session.";
  } else if (status.state === "error") {
    elements.composerCaption.textContent = "The model is not ready. Review the model status above and try again.";
  } else {
    elements.composerCaption.textContent = "Load the local model from the model menu before sending. Messages stay in this page session.";
  }

  chatController.updateRuntimeControls();
  renderInferenceReadiness();
  maybeAutoFallback(status);
}

async function maybeAutoFallback(status) {
  if (
    state.runtimeMode !== "auto"
    || state.activeRuntime !== runtime
    || status.state !== "error"
    || ![
      "GPU_DEVICE_LOST",
      "GPU_VALIDATION_ERROR",
      "GPU_DEVICE_INITIALIZATION_FAILED",
      "GPU_BUFFER_PROBE_FAILED",
      "WEBGPU_UNAVAILABLE",
      "INSUFFICIENT_GPU_RESOURCES",
      "MODEL_DISPOSED"
    ].includes(status.errorCode)
    || state.autoFallbackPromise
  ) return;
  state.autoFallbackPromise = (async () => {
    try {
      const installed = await modelStorage.list();
      const candidate = installed.find((model) => !model.active) ?? installed[0];
      if (!candidate) {
        elements.modelStatus.textContent = `${status.message} AUTO could not switch to CPU because no GGUF model is installed.`;
        return;
      }
      elements.modelStatus.textContent = `${status.message} AUTO is switching to the installed GGUF/WASM model.`;
      await loadStoredGGUF(candidate.id);
      showNotification("WebGPU failed; AUTO loaded the installed GGUF model on CPU. The interrupted response was not retried.");
    } catch (error) {
      elements.modelStatus.textContent = error instanceof Error
        ? `WebGPU failed and AUTO could not load CPU fallback: ${error.message}`
        : "WebGPU failed and AUTO could not load CPU fallback.";
    } finally {
      state.autoFallbackPromise = null;
    }
  })();
  await state.autoFallbackPromise;
}

async function loadStoredGGUF(id) {
  const records = await modelStorage.list();
  const record = records.find((entry) => entry.id === id);
  if (!record) throw new Error("The selected GGUF model is no longer installed.");
  const files = await modelStorage.getFiles(id);
  const validation = await validateGGUFFiles(files);
  const plan = getResourcePlan();
  const estimate = confirmModelFit(plan, {
    workerSupported: typeof Worker === "function",
    secureContext: globalThis.isSecureContext === true
  }, validation);
  await activateRuntime(ggufRuntime);
  if (ggufRuntime.modelLoaded) await ggufRuntime.unload();
  await ggufRuntime.loadLocalFiles(files, {
    contextWindow: plan.contextWindow,
    threads: plan.threads
  });
  state.activeInstalledModelId = id;
  await modelStorage.setActive(id);
  await renderInstalledGGUFModels();
  elements.ggufDownloadStatus.textContent =
    `Loaded ${record.names.join(", ")} · ${validation.architecture} · ${estimate?.estimatedMinimumBytes === null ? estimate?.note : `minimum estimate ${formatBytes(estimate?.estimatedMinimumBytes)}`}`;
  return record;
}

async function renderInstalledGGUFModels() {
  elements.installedGgufList.replaceChildren();
  try {
    const records = await modelStorage.list();
    if (!records.length) {
      const item = document.createElement("li");
      item.textContent = "No installed GGUF models.";
      elements.installedGgufList.append(item);
      return;
    }
    records.forEach((record) => {
      const item = document.createElement("li");
      item.className = "cached-model-item";
      const details = document.createElement("span");
      const architecture = record.validation?.architecture || "architecture not recorded";
      const sourceHost = (() => {
        try {
          return new URL(record.source).host;
        } catch {
          return "device upload";
        }
      })();
      const revision = record.modelRevision ? ` · revision ${record.modelRevision.slice(0, 12)}` : "";
      const formatVersion = Number.isInteger(record.formatVersion) ? ` · GGUF v${record.formatVersion}` : "";
      const quantizationHint = record.names.join(" ").match(/\bQ\d(?:_[A-Z0-9]+)*/i)?.[0];
      const compatibility = record.active && ggufRuntime.modelLoaded
        ? "loaded successfully in this session"
        : "runtime not load-tested";
      details.textContent =
        `${record.names.join(", ")} · ${architecture} · ${formatBytes(record.sizeBytes)} · ${sourceHost}` +
        `${revision}${formatVersion}` +
        `${quantizationHint ? ` · filename quantization hint ${quantizationHint}` : ""} · ${compatibility}`;
      const load = document.createElement("button");
      load.type = "button";
      load.className = "cached-model-remove";
      load.textContent = "Activate";
      load.disabled = record.active && ggufRuntime.modelLoaded;
      load.addEventListener("click", async () => {
        try {
          await loadStoredGGUF(record.id);
        } catch (error) {
          displayOperationError(error);
        }
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "cached-model-remove";
      remove.textContent = "Delete";
      remove.disabled = record.active && ggufRuntime.modelLoaded;
      remove.addEventListener("click", async () => {
        try {
          if (record.active && ggufRuntime.modelLoaded) await ggufRuntime.unload();
          await modelStorage.setActive(null);
          await modelStorage.remove(record.id);
          if (state.activeInstalledModelId === record.id) state.activeInstalledModelId = null;
          await renderInstalledGGUFModels();
        } catch (error) {
          displayOperationError(error);
        }
      });
      item.append(details, load, remove);
      elements.installedGgufList.append(item);
    });
  } catch (error) {
    const item = document.createElement("li");
    item.textContent = error instanceof Error ? error.message : "Installed model storage is unavailable.";
    elements.installedGgufList.append(item);
  }
}

async function installDownloadedGGUF(url, checksum = null, expectedBytes = null) {
  if (state.loadingModel) return;
  state.loadingModel = true;
  state.downloadController = new AbortController();
  elements.downloadGgufButton.disabled = true;
  elements.cancelGgufDownloadButton.hidden = false;
  elements.ggufDownloadProgress.hidden = false;
  elements.ggufDownloadProgress.removeAttribute("value");
  elements.ggufDownloadStatus.textContent = "Validating HTTPS URL and checking Range/CORS while downloading…";
  let downloaded;
  let stagingRemoved = false;
  try {
    downloaded = await downloadGGUF(url, {
      signal: state.downloadController.signal,
      sha256: checksum || null,
      expectedBytes,
      onProgress: ({ loaded, total, bytesPerSecond, resumable }) => {
        if (Number.isFinite(total) && total > 0) {
          elements.ggufDownloadProgress.value = Math.min(1, loaded / total);
        } else {
          elements.ggufDownloadProgress.removeAttribute("value");
        }
        elements.ggufDownloadStatus.textContent =
          `Downloaded ${formatBytes(loaded)}${total ? ` of ${formatBytes(total)}` : ""}` +
          `${bytesPerSecond ? ` · ${formatBytes(bytesPerSecond)}/s` : ""}` +
          `${resumable ? " · Range supported" : ""}`;
      }
    });
    const record = await modelStorage.saveFiles([downloaded.file], {
      source: downloaded.source,
      validation: downloaded.validation
    });
    await removeStagedGGUF(navigator.storage, downloaded.downloadUrl);
    stagingRemoved = true;
    await loadStoredGGUF(record.id);
    elements.ggufDownloadStatus.textContent =
      `Installed and loaded ${downloaded.name} · SHA-256 ${downloaded.sha256.slice(0, 16)}…`;
  } catch (error) {
    let cleanupMessage = "";
    if (downloaded && !stagingRemoved) {
      try {
        await removeStagedGGUF(navigator.storage, downloaded.downloadUrl);
      } catch (cleanupError) {
        cleanupMessage = ` Staged model cleanup failed: ${cleanupError instanceof Error ? cleanupError.message : "unknown storage error"}.`;
      }
    }
    elements.ggufDownloadStatus.textContent = error instanceof Error
      ? `${error.message}${error.name === "AbortError" ? " Partial bytes are retained when possible for a Range resume." : ""}`
      : "GGUF download or installation failed.";
    elements.ggufDownloadStatus.textContent += cleanupMessage;
  } finally {
    state.downloadController = null;
    state.loadingModel = false;
    elements.downloadGgufButton.disabled = false;
    elements.cancelGgufDownloadButton.hidden = true;
    elements.cancelGgufDownloadButton.disabled = false;
    elements.ggufDownloadProgress.hidden = true;
    if (!state.loadingModel) renderRuntimeStatus(state.activeRuntime?.status ?? runtime.status);
  }
}

const runtime = new LocalAIRuntime({
  onStatus: (status) => {
    if (state.activeRuntime === runtime) renderRuntimeStatus(status);
  }
});
const modelCatalog = new ModelCatalog();
const ggufRuntime = new GGUFLocalRuntime({
  onStatus: (status) => {
    if (state.activeRuntime === ggufRuntime) renderRuntimeStatus(status);
  },
  onCachedModels: renderGGUFCachedModels
});
const modelStorage = new ModelStorage();

function getResourcePlan(model = null) {
  const plan = createResourcePlan({ model, mode: state.performanceMode });
  plan.contextWindow = Math.min(plan.contextWindow, state.contextWindow);
  plan.threads = state.cpuThreads;
  return plan;
}

function setCapabilityValue(id, text, state = "neutral") {
  const element = document.querySelector(`#${id}`);
  element.textContent = text;
  element.dataset.state = state;
}

function renderCapabilities(capabilities) {
  const { webGPU, storage, compatibility } = capabilities;
  const webGPUStatus = webGPU.status === "requires-secure-context"
    ? "Requires secure context"
    : webGPU.apiSupported
      ? "API supported"
      : webGPU.status === "error"
        ? "Check failed"
        : "Unavailable";
  const adapterStatus = webGPU.adapterAvailable === true
    ? "Available"
    : webGPU.adapterAvailable === false
      ? "Not available"
      : webGPU.status === "requires-secure-context"
        ? "Not checked — secure context required"
        : webGPU.status === "error"
          ? "Check failed"
          : "Unavailable";
  const webGPUState = webGPU.status === "requires-secure-context" || webGPU.status === "error" || !webGPU.apiSupported
    ? "unavailable"
    : "available";

  setCapabilityValue("compatibilityStatus", compatibility.label, compatibility.status);
  setCapabilityValue("secureContextStatus", capabilities.secureContext ? "Secure" : "Not secure", capabilities.secureContext ? "available" : "unavailable");
  setCapabilityValue("webGPUStatus", webGPUStatus, webGPUState);
  setCapabilityValue("gpuAdapterStatus", adapterStatus, webGPU.adapterAvailable ? "available" : "unavailable");
  setCapabilityValue("workerStatus", capabilities.workerSupported ? "Available" : "Unavailable", capabilities.workerSupported ? "available" : "unavailable");
  setCapabilityValue("indexedDBStatus", capabilities.indexedDBSupported ? "Available" : "Unavailable", capabilities.indexedDBSupported ? "available" : "unavailable");
  setCapabilityValue("storageApiStatus", storage.supported ? "Available" : "Unavailable", storage.supported ? "available" : "unavailable");

  const opfsStatus = {
    available: "Available",
    unsupported: "Unsupported",
    "requires-secure-context": "Requires secure context",
    unavailable: "Unavailable",
    error: "Check failed"
  }[storage.opfs.status] ?? "Unavailable";
  setCapabilityValue("opfsStatus", opfsStatus, storage.opfs.status === "available" ? "available" : "unavailable");
  const profile = capabilities.deviceProfile;
  setCapabilityValue(
    "cpuArchitectureStatus",
    profile.cpuArchitecture
      ? `${profile.cpuArchitecture.architecture || "unknown"}${profile.cpuArchitecture.bitness ? ` · ${profile.cpuArchitecture.bitness}-bit` : ""}`
      : "Not exposed by this browser"
  );
  setCapabilityValue("logicalCoresStatus", profile.logicalCores ?? "Not exposed by this browser");
  setCapabilityValue(
    "reportedMemoryStatus",
    profile.reportedDeviceMemoryGb === null
      ? "Not exposed by this browser"
      : `~${profile.reportedDeviceMemoryGb} GB (approximate; not free RAM)`
  );
  setCapabilityValue(
    "wasmCapabilitiesStatus",
    `SIMD ${profile.wasmSimd ? "available" : "unavailable"} · threads ${profile.wasmThreads ? "available" : "requires unsupported isolation"}`
  );
  setCapabilityValue("modelRecommendationStatus", profile.modelRecommendation);
  setCapabilityValue("storageUsage", storage.estimateStatus === "available" || storage.estimateStatus === "partial"
    ? formatBytes(storage.usageBytes)
    : "Unavailable");
  setCapabilityValue("storageQuota", storage.estimateStatus === "available" || storage.estimateStatus === "partial"
    ? formatBytes(storage.quotaBytes)
    : "Unavailable");
  if (webGPU.adapterInfo) {
    const labels = { vendor: "Vendor", architecture: "Architecture", device: "Device", description: "Description" };
    elements.adapterDetails.textContent = `Adapter details provided by the browser: ${Object.entries(webGPU.adapterInfo)
      .map(([key, value]) => `${labels[key]}: ${value}`)
      .join(" · ")}`;
  } else {
    elements.adapterDetails.textContent = webGPU.adapterAvailable
      ? "The browser did not expose adapter details."
      : "No adapter details are available.";
  }
  if (webGPU.features?.length) {
    elements.adapterDetails.textContent += ` · Features: ${webGPU.features.join(", ")}`;
  }
  if (webGPU.limits && Object.keys(webGPU.limits).length) {
    elements.adapterDetails.textContent += ` · Limits: ${Object.entries(webGPU.limits).map(([key, value]) => `${key} ${value}`).join(", ")}`;
  }
  elements.adapterDetails.hidden = false;

  elements.capabilityWarnings.replaceChildren();
  const warnings = compatibility.warnings.length
    ? [...compatibility.warnings]
    : ["Browser capabilities were detected; this does not guarantee a model will fit or run."];
  const gpuCompatibility = inspectWebGPUCompatibility(webGPU.adapterInfo, navigator.userAgent);
  if (gpuCompatibility.knownDeviceLossRisk) {
    warnings.push("Compatibility notice: some Android Qualcomm/Adreno browser and driver combinations report WebGPU device loss. This device is not blocked; try WebLLM, or choose GGUF/WASM to run inference on CPU if it fails.");
  }
  warnings.forEach((warning) => {
    const item = document.createElement("li");
    item.textContent = warning;
    elements.capabilityWarnings.append(item);
  });
  state.capabilitiesChecked = true;
  renderInferenceReadiness();
}

async function checkDeviceCapabilities() {
  elements.checkCapabilitiesButton.disabled = true;
  elements.checkCapabilitiesButton.textContent = "Checking…";
  elements.capabilityWarnings.replaceChildren();
  const progress = document.createElement("li");
  progress.textContent = "Checking browser APIs and requesting a GPU adapter…";
  elements.capabilityWarnings.append(progress);

  try {
    const capabilities = await detectDeviceCapabilities();
    renderCapabilities(capabilities);
  } catch (error) {
    console.error("Device capability detection failed:", error);
    [
      "compatibilityStatus",
      "secureContextStatus",
      "webGPUStatus",
      "gpuAdapterStatus",
      "workerStatus",
      "indexedDBStatus",
      "storageApiStatus",
      "opfsStatus",
      "storageUsage",
      "storageQuota",
      "inferenceStatus"
    ].forEach((id) => setCapabilityValue(id, "Check failed", "error"));
    elements.capabilityWarnings.replaceChildren();
    const warning = document.createElement("li");
    warning.textContent = "The browser capability check could not be completed. Try again later.";
    elements.capabilityWarnings.append(warning);
  } finally {
    elements.checkCapabilitiesButton.disabled = false;
    elements.checkCapabilitiesButton.textContent = "Check again";
  }
}

function renderWebLLMModels(models) {
  const selectedId = state.selectedWebLLMModel?.id ?? elements.webllmModelSelect.value;
  elements.webllmModelSelect.replaceChildren();
  models.forEach((model) => {
    const option = document.createElement("option");
    option.value = model.id;
    option.textContent = model.name;
    elements.webllmModelSelect.append(option);
  });
  if (models.some((model) => model.id === selectedId)) {
    elements.webllmModelSelect.value = selectedId;
  }
  state.selectedWebLLMModel = models.find((model) => model.id === elements.webllmModelSelect.value) ?? models[0] ?? null;
  renderSelectedModelDetails();
}

function renderSelectedModelDetails() {
  const model = state.selectedWebLLMModel;
  if (!state.activeRuntime?.modelLoaded) {
    elements.modelButtonLabel.textContent = model?.name ?? "Choose model";
  }
  if (!model) {
    elements.modelDescription.textContent = "No verified WebLLM models matched that search.";
    elements.loadModelButton.disabled = true;
    return;
  }
  const size = model.estimatedDownloadSizeBytes === null
    ? "Download size not verified"
    : `Estimated download ${formatBytes(model.estimatedDownloadSizeBytes)}`;
  const vram = model.estimatedVramMb === null
    ? "VRAM estimate not published"
    : `Published VRAM estimate ${model.estimatedVramMb} MB`;
  const systemRam = Number.isFinite(model.recommendedSystemRamMb)
    ? `Recommended system RAM ${model.recommendedSystemRamMb} MB`
    : "Recommended system RAM not published";
  const quantization = model.configuration?.quantization || "quantization not published";
  const runtime = model.runtime === "webllm" ? "WebLLM · WebGPU" : "GGUF · WASM/CPU";
  const languageNames = {
    "vi-VN": "Vietnamese",
    "ru-RU": "Russian",
    "en-US": "English (US)",
    "zh-CN": "Simplified Chinese"
  };
  const listedLanguages = Array.isArray(model.languageSupport)
    ? model.languageSupport.map((code) => languageNames[code] ?? code)
    : [];
  const languageNote = listedLanguages.length
    ? `Catalog language tags: ${listedLanguages.join(", ")}. These are intended capabilities, not benchmarked output quality.`
    : "Language support is not specified in the catalog; Vietnamese output quality is unverified.";
  const vietnameseNote = listedLanguages.length && !model.languageSupport.includes("vi-VN")
    ? " Vietnamese is not listed; responses may be unreliable."
    : "";
  elements.modelDescription.textContent =
    `${model.description} ${size}. ${vram}. ${systemRam}. Quantization ${quantization}. Runtime ${runtime}. ` +
    `${languageNote}${vietnameseNote} ` +
    `Compatibility is verified only for this catalog/runtime configuration, not for every device.`;
  elements.loadModelButton.disabled = false;
}

async function loadModelCatalog(query = "") {
  try {
    const catalog = await modelCatalog.load();
    state.catalogModels = catalog.models;
    const models = await modelCatalog.search(query);
    renderWebLLMModels(models);
    if (!models.length) elements.modelStatus.textContent = "No verified models match this search.";
  } catch (error) {
    elements.modelStatus.textContent = error instanceof Error ? error.message : "The model catalog could not be loaded.";
    elements.loadModelButton.disabled = true;
  }
}

async function activateRuntime(nextRuntime) {
  if (state.activeRuntime === nextRuntime) {
    chatController.setRuntime(nextRuntime);
    return;
  }
  const previousRuntime = state.activeRuntime;
  if (previousRuntime?.modelLoaded) {
    await previousRuntime.unload();
    markRuntimeCacheInactive(previousRuntime);
  }
  state.activeRuntime = nextRuntime;
  chatController.setRuntime(nextRuntime);
  renderRuntimeStatus(nextRuntime.status);
}

function markRuntimeCacheInactive(targetRuntime) {
  const cache = targetRuntime === runtime ? state.webllmCache : state.ggufCache;
  cache?.forEach((entry) => {
    entry.active = false;
  });
  renderModelCache();
}

function displayOperationError(error, operation) {
  const message = error instanceof Error ? error.message : "The model operation failed.";
  elements.modelStatus.textContent = message;
  if (operation === "find") elements.huggingFaceModelStatus.textContent = message;
}

async function loadSelectedWebLLMModel() {
  if (!state.selectedWebLLMModel) return;
  if (state.runtimeMode === "cpu") {
    elements.modelStatus.textContent = "CPU mode uses GGUF/WASM weights. Install or activate a GGUF model in Model Center.";
    openCpuModelPicker();
    return;
  }
  state.loadingModel = true;
  try {
    if (state.runtimeMode === "auto") {
      const capability = await detectWebGPU();
      const installedModels = await modelStorage.list().catch((error) => {
        elements.ggufDownloadStatus.textContent = error.message;
        return [];
      });
      const choice = chooseRuntime("auto", {
        webGPUAvailable: capability.adapterAvailable === true,
        ggufModelAvailable: installedModels.length > 0
      });
      if (choice.runtime === "gguf") {
        await loadStoredGGUF(installedModels[0].id);
        return;
      }
      if (!choice.runtime) throw new Error(choice.reason);
    }
    const plan = getResourcePlan(state.selectedWebLLMModel);
    const fit = assessModelFit(plan, {
      workerSupported: typeof Worker === "function",
      secureContext: globalThis.isSecureContext === true
    });
    if (!fit.safe) throw new Error(fit.reason);
    if (fit.requiresConfirmation && !window.confirm(`${fit.reason}\n\nContinue loading?`)) {
      throw new Error("Model loading was cancelled after the resource warning.");
    }
    await activateRuntime(runtime);
    const model = await modelCatalog.getVerifiedModel(state.selectedWebLLMModel.id);
    await runtime.loadModel(model.id, { contextWindow: plan.contextWindow });
  } catch (error) {
    displayOperationError(error);
    runtime.publishStatus({
      state: error?.code === "CANCELLED" ? "cancelled" : "error",
      message: error instanceof Error ? error.message : "The local model could not be loaded.",
      errorCode: error?.code || "MODEL_INITIALIZATION_FAILED",
      modelLoaded: runtime.modelLoaded,
      modelId: runtime.modelId
    });
  } finally {
    state.loadingModel = false;
    renderRuntimeStatus(runtime.status);
  }
}

async function loadLocalGGUF() {
  const files = elements.ggufFilesInput.files;
  if (!files?.length) {
    elements.modelStatus.textContent = "Choose one GGUF file or a complete numbered shard set first.";
    return;
  }
  if (state.runtimeMode === "gpu") {
    elements.modelStatus.textContent = "GPU mode uses WebLLM catalog models. Change runtime preference to AUTO or CPU to load GGUF/WASM.";
    return;
  }
  state.loadingModel = true;
  try {
    const plan = getResourcePlan();
    const validation = await validateGGUFFiles([...files]);
    const estimate = confirmModelFit(plan, {
      workerSupported: typeof Worker === "function",
      secureContext: globalThis.isSecureContext === true
    }, validation);
    let persistenceNote = "";
    let installed;
    try {
      installed = await modelStorage.saveFiles([...files], {
        source: "device-upload",
        validation
      });
    } catch (storageError) {
      persistenceNote =
        `It could not be installed persistently: ${storageError.message}. Loading this file for this session only.`;
    }
    await activateRuntime(ggufRuntime);
    if (ggufRuntime.modelLoaded) await ggufRuntime.unload();
    const modelFiles = installed ? await modelStorage.getFiles(installed.id) : [...files];
    await ggufRuntime.loadLocalFiles(modelFiles, {
      contextWindow: plan.contextWindow,
      threads: plan.threads
    });
    if (installed) {
      state.activeInstalledModelId = installed.id;
      await modelStorage.setActive(installed.id);
      await renderInstalledGGUFModels();
    }
    elements.ggufDownloadStatus.textContent =
      `${validation.architecture} · ${validation.shardCount} shard(s) · ` +
      `${estimate?.estimatedMinimumBytes === null ? estimate?.note : `minimum estimate ${formatBytes(estimate?.estimatedMinimumBytes)}`}` +
      `${persistenceNote ? ` · ${persistenceNote}` : ""}`;
  } catch (error) {
    displayOperationError(error);
  } finally {
    state.loadingModel = false;
    renderRuntimeStatus(ggufRuntime.status);
  }
}

async function findHuggingFaceGGUF(event) {
  event.preventDefault();
  state.hfRepository = null;
  elements.huggingFaceGgufSelect.hidden = true;
  elements.huggingFaceFileLabel.hidden = true;
  elements.loadHuggingFaceModelButton.hidden = true;
  elements.findHuggingFaceModelButton.disabled = true;
  elements.huggingFaceModelStatus.textContent = "Checking the public repository and its GGUF files…";
  try {
    const repository = await modelCatalog.findHuggingFaceGGUFRepository(elements.huggingFaceRepoInput.value);
    state.hfRepository = repository;
    elements.huggingFaceGgufSelect.replaceChildren();
    repository.files.forEach((file) => {
      const option = document.createElement("option");
      option.value = file.name;
      option.textContent = `${file.name}${Number.isFinite(file.sizeBytes) ? ` · ${formatBytes(file.sizeBytes)}` : " · size unavailable"}`;
      elements.huggingFaceGgufSelect.append(option);
    });
    elements.huggingFaceFileLabel.hidden = false;
    elements.huggingFaceGgufSelect.hidden = false;
    elements.loadHuggingFaceModelButton.hidden = false;
    elements.huggingFaceModelStatus.textContent =
      `Found ${repository.files.length} GGUF file${repository.files.length === 1 ? "" : "s"} in ${repository.repository}. Runtime compatibility is checked when loading.`;
  } catch (error) {
    displayOperationError(error, "find");
  } finally {
    elements.findHuggingFaceModelButton.disabled = false;
  }
}

async function loadHuggingFaceGGUF() {
  if (!state.hfRepository || !elements.huggingFaceGgufSelect.value) return;
  if (state.runtimeMode === "gpu") {
    elements.huggingFaceModelStatus.textContent = "GPU mode uses WebLLM catalog models. Change runtime preference to AUTO or CPU to load GGUF/WASM.";
    return;
  }
  const file = elements.huggingFaceGgufSelect.value;
  const fileInfo = state.hfRepository.files.find((entry) => entry.name === file);
  const encodedRepository = state.hfRepository.repository.split("/").map(encodeURIComponent).join("/");
  const encodedFile = file.split("/").map(encodeURIComponent).join("/");
  const url = `https://huggingface.co/${encodedRepository}/resolve/${encodeURIComponent(state.hfRepository.revision)}/${encodedFile}`;
  await installDownloadedGGUF(url, null, fileInfo?.sizeBytes ?? null);
  elements.huggingFaceModelStatus.textContent = elements.ggufDownloadStatus.textContent;
}

async function submitDirectGGUFDownload(event) {
  event.preventDefault();
  if (state.runtimeMode === "gpu") {
    elements.ggufDownloadStatus.textContent = "GPU mode uses WebLLM catalog models. Change runtime preference to AUTO or CPU to install GGUF/WASM.";
    return;
  }
  await installDownloadedGGUF(elements.directGgufUrlInput.value.trim(), elements.ggufChecksumInput.value.trim());
}

function cancelGGUFDownload() {
  if (!state.downloadController) return;
  state.downloadController.abort();
  elements.cancelGgufDownloadButton.disabled = true;
}

async function unloadActiveModel() {
  const activeRuntime = state.activeRuntime;
  if (!activeRuntime) return;
  try {
    await activeRuntime.unload();
    if (activeRuntime === ggufRuntime) {
      state.activeInstalledModelId = null;
      await modelStorage.setActive(null);
      await renderInstalledGGUFModels();
    }
    markRuntimeCacheInactive(activeRuntime);
  } catch (error) {
    displayOperationError(error);
  } finally {
    renderRuntimeStatus(activeRuntime.status);
  }
}

async function cancelModelLoad() {
  try {
    if (state.activeRuntime === runtime) {
      runtime.cancelModelLoad();
    } else if (state.activeRuntime === ggufRuntime) {
      ggufRuntime.abort();
    }
  } catch (error) {
    displayOperationError(error);
  }
}

function renderModelCache() {
  const items = [...(state.webllmCache ?? []), ...(state.ggufCache ?? [])];
  elements.cachedModelList.replaceChildren();
  if (!items.length && !(state.cacheErrors?.length)) {
    const empty = document.createElement("li");
    empty.textContent = "No cached models were found.";
    elements.cachedModelList.append(empty);
  }
  items.forEach((entry) => {
    const item = document.createElement("li");
    item.className = "cached-model-item";
    const name = document.createElement("span");
    name.className = "cached-model-name";
    name.textContent = `${entry.name}${Number.isFinite(entry.size) ? ` · ${formatBytes(entry.size)}` : ""}`;
    item.append(name);
    if (entry.remove) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "cached-model-remove";
      remove.textContent = "Remove";
      remove.disabled = entry.active;
      remove.title = entry.active ? "Unload the active model before removing it" : "Remove cached model files";
      remove.addEventListener("click", () => removeCachedModel(entry));
      item.append(remove);
    }
    elements.cachedModelList.append(item);
  });
  (state.cacheErrors ?? []).forEach((message) => {
    const error = document.createElement("li");
    error.textContent = message;
    elements.cachedModelList.append(error);
  });
}

function renderGGUFCachedModels(models = []) {
  state.ggufCache = models
    .filter((model) => model.status !== "deleted")
    .map((model) => ({
      kind: "gguf",
      id: model.url,
      name: model.url,
      size: model.size,
      active: state.activeRuntime === ggufRuntime && model.active,
      remove: true
    }));
  renderModelCache();
}

async function refreshModelCache() {
  elements.refreshModelCacheButton.disabled = true;
  elements.cachedModelList.replaceChildren();
  const loading = document.createElement("li");
  loading.textContent = "Checking browser model caches…";
  elements.cachedModelList.append(loading);
  const errors = [];
  state.webllmCache = [];
  try {
    const catalog = await modelCatalog.load();
    state.catalogModels = catalog.models;
    const webllmCache = [];
    for (const model of catalog.models) {
      try {
        const cacheStatus = await runtime.getCachedModelStatus(model.id);
        if (cacheStatus.cached) {
          webllmCache.push({
            kind: "webllm",
            id: model.id,
            name: model.name,
            active: state.activeRuntime === runtime && runtime.modelLoaded && runtime.modelId === model.id,
            remove: true
          });
        }
      } catch (error) {
        errors.push(`WebLLM cache: ${error instanceof Error ? error.message : "Could not inspect cache."}`);
        break;
      }
    }
    state.webllmCache = webllmCache;
  } catch (error) {
    errors.push(`WebLLM catalog: ${error instanceof Error ? error.message : "Could not load catalog."}`);
  }
  try {
    await ggufRuntime.listCachedModels();
  } catch (error) {
    errors.push(`GGUF cache: ${error instanceof Error ? error.message : "Could not inspect cache."}`);
  }
  state.cacheErrors = errors;
  renderModelCache();
  elements.refreshModelCacheButton.disabled = false;
}

async function removeCachedModel(entry) {
  try {
    if (entry.active && entry.kind === "gguf") await ggufRuntime.unload();
    if (entry.kind === "webllm") {
      if (runtime.modelLoaded && runtime.modelId === entry.id) await runtime.unload();
      await runtime.removeCachedModel(entry.id);
    } else {
      await ggufRuntime.removeCachedModel(entry.id);
    }
    await refreshModelCache();
  } catch (error) {
    displayOperationError(error);
  }
}

async function removeActiveWebLLMCache() {
  const modelId = runtime.modelId;
  if (!modelId) return;
  try {
    if (runtime.modelLoaded) await runtime.unload();
    await runtime.removeCachedModel(modelId);
    await refreshModelCache();
  } catch (error) {
    displayOperationError(error);
  }
}

const localDatabase = new LocalDatabase();
const memoryManager = new MemoryManager(localDatabase);
const knowledgeManager = new KnowledgeManager(localDatabase);

function applyGenerationSettings() {
  const config = normalizeGenerationConfig({
    temperature: elements.temperatureInput.value,
    topP: elements.topPInput.value,
    topK: elements.topKInput.value,
    contextMessageLimit: elements.contextLimitInput.value
  });
  chatController.setGenerationConfig(config);
  localDatabase.putSetting("generationConfig", config).catch(() => {});
  return config;
}

async function renderMemories() {
  try {
    const memories = await memoryManager.list();
    elements.memoryList.replaceChildren();
    if (!memories.length) {
      const item = document.createElement("li");
      item.textContent = "No local memories saved.";
      elements.memoryList.append(item);
      elements.memoryStatus.textContent = "Memory is enabled. No memories have been saved.";
      return;
    }
    memories.forEach((memory) => {
      const item = document.createElement("li");
      item.className = "cached-model-item";
      const text = document.createElement("span");
      text.textContent = `${memory.kind}: ${memory.text}`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "cached-model-remove";
      remove.textContent = "Delete";
      remove.addEventListener("click", async () => {
        await memoryManager.delete(memory.id);
        await renderMemories();
      });
      item.append(text, remove);
      elements.memoryList.append(item);
    });
    elements.memoryStatus.textContent = `${memories.length} local memory record${memories.length === 1 ? "" : "s"}.`;
  } catch (error) {
    elements.memoryStatus.textContent = "Local memory could not be opened.";
  }
}

function showNotification(message) {
  elements.appNotification.textContent = message;
  elements.appNotification.hidden = false;
  window.clearTimeout(showNotification.timer);
  showNotification.timer = window.setTimeout(() => {
    elements.appNotification.hidden = true;
  }, 4200);
}

function updateNetworkStatus(notify = true) {
  const online = navigator.onLine !== false;
  elements.networkIndicator.dataset.online = String(online);
  elements.networkIndicatorLabel.textContent = online ? "Online" : "Offline";
  if (!online && notify) showNotification("Offline — saved conversations remain available. Model downloads require a network.");
  else if (online && notify) showNotification("Back online.");
}

async function refreshStorageEstimate() {
  if (!navigator.storage?.estimate) {
    elements.settingsStorageUsage.textContent = "Unavailable";
    elements.settingsStorageQuota.textContent = "Unavailable";
    return;
  }
  try {
    const estimate = await navigator.storage.estimate();
    const usage = Number.isFinite(estimate?.usage) && estimate.usage >= 0 ? estimate.usage : null;
    const quota = Number.isFinite(estimate?.quota) && estimate.quota >= 0 ? estimate.quota : null;
    elements.settingsStorageUsage.textContent = usage === null ? "Unavailable" : formatBytes(usage);
    elements.settingsStorageQuota.textContent = quota === null ? "Unavailable" : formatBytes(quota);
  } catch {
    elements.settingsStorageUsage.textContent = "Unavailable";
    elements.settingsStorageQuota.textContent = "Unavailable";
  }
}

async function persistManagerState(manager = chatController.manager) {
  const activeConversationId = manager.activeConversationId;
  await localDatabase.putSetting("activeConversationId", activeConversationId);
  await localDatabase.putSetting("theme", state.theme);
  await localDatabase.putSetting("selectedModel", state.selectedWebLLMModel?.id || null);
  await localDatabase.replaceConversations(manager.conversations);
  const activeConversation = manager.getActiveConversation();
  if (activeConversation) await memoryManager.summarizeConversation(activeConversation);
  await refreshStorageEstimate();
}

async function initializeLocalPersistence() {
  try {
    const [conversations, activeConversationId, savedTheme, savedModelId, memoryEnabled, savedGeneration, savedPerformance, savedLanguageMode, savedFixedLanguage, savedReasoningMode, savedRuntimeMode, savedContextWindow, savedCpuThreads] = await Promise.all([
      localDatabase.getConversations(),
      localDatabase.getSetting("activeConversationId"),
      localDatabase.getSetting("theme"),
      localDatabase.getSetting("selectedModel"),
      localDatabase.getSetting("memoryEnabled"),
      localDatabase.getSetting("generationConfig"),
      localDatabase.getSetting("performanceMode"),
      localDatabase.getSetting("languageMode"),
      localDatabase.getSetting("fixedLanguage"),
      localDatabase.getSetting("reasoningMode"),
      localDatabase.getSetting("runtimeMode"),
      localDatabase.getSetting("contextWindow"),
      localDatabase.getSetting("cpuThreads")
    ]);
    chatController.manager.restore(conversations, activeConversationId);
    if (savedTheme === "light" || savedTheme === "dark") setTheme(savedTheme);
    if (typeof savedModelId === "string") {
      const savedModel = state.catalogModels.find((model) => model.id === savedModelId);
      if (savedModel) {
        state.selectedWebLLMModel = savedModel;
        elements.webllmModelSelect.value = savedModel.id;
        renderSelectedModelDetails();
      }
    }
    const enabled = memoryEnabled !== false;
    memoryManager.setEnabled(enabled);
    chatController.setMemoryManager(memoryManager);
    chatController.setKnowledgeManager(knowledgeManager);
    elements.memoryEnabledInput.checked = enabled;
    await renderMemories();
    if (savedGeneration && typeof savedGeneration === "object") {
      elements.temperatureInput.value = String(savedGeneration.temperature ?? 0.7);
      elements.topPInput.value = String(savedGeneration.topP ?? 0.9);
      elements.topKInput.value = String(savedGeneration.topK ?? 40);
      elements.contextLimitInput.value = String(savedGeneration.contextMessageLimit ?? 24);
    }
    if (savedPerformance === "eco" || savedPerformance === "performance" || savedPerformance === "balanced") {
      state.performanceMode = savedPerformance;
      elements.performanceModeSelect.value = savedPerformance;
    }
    if (savedLanguageMode === "fixed" || savedLanguageMode === "auto") state.languageMode = savedLanguageMode;
    if (["vi-VN", "ru-RU", "en-US", "zh-CN"].includes(savedFixedLanguage)) state.fixedLanguage = savedFixedLanguage;
    if (typeof savedReasoningMode === "boolean") state.reasoningMode = savedReasoningMode;
    state.runtimeMode = normalizeRuntimeMode(savedRuntimeMode);
    elements.runtimeModeSelect.value = state.runtimeMode;
    if ([1024, 2048, 4096, 8192].includes(savedContextWindow)) state.contextWindow = savedContextWindow;
    if (Number.isInteger(savedCpuThreads) && savedCpuThreads >= 1 && savedCpuThreads <= 32) state.cpuThreads = savedCpuThreads;
    elements.contextWindowSelect.value = String(state.contextWindow);
    elements.cpuThreadsInput.value = String(state.cpuThreads);
    elements.languageModeSelect.value = state.languageMode;
    elements.fixedLanguageSelect.value = state.fixedLanguage;
    elements.reasoningModeInput.checked = state.reasoningMode;
    chatController.setLanguageMode(state.languageMode, state.fixedLanguage);
    chatController.setReasoningMode(state.reasoningMode);
    applyGenerationSettings();
    chatController.render();
    elements.localStorageStatus.textContent = conversations.length
      ? `${conversations.length} conversation${conversations.length === 1 ? "" : "s"} restored from this device.`
      : "No saved conversations. New conversations will be saved automatically.";
  } catch (error) {
    elements.localStorageStatus.textContent = "Local conversation storage could not be opened.";
    showNotification(error instanceof Error ? error.message : "IndexedDB storage is unavailable.");
  }
  chatController.manager.setChangeHandler(() => {
    window.clearTimeout(state.saveTimer);
    state.saveTimer = window.setTimeout(async () => {
      try {
        await persistManagerState();
        elements.localStorageStatus.textContent = "Conversations saved locally on this device.";
      } catch (error) {
        elements.localStorageStatus.textContent = "A conversation could not be saved locally.";
        showNotification(error instanceof Error ? error.message : "Conversation save failed.");
      }
    }, 180);
  });
}

async function exportConversations() {
  try {
    const conversations = await localDatabase.getConversations();
    const exportDocument = {
      format: "vwuai-conversations",
      version: 1,
      exportedAt: new Date().toISOString(),
      conversations
    };
    const blob = new Blob([JSON.stringify(exportDocument, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vwuai-conversations-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showNotification("Conversation export created.");
  } catch (error) {
    showNotification(error instanceof Error ? error.message : "Conversation export failed.");
  }
}

function validateImportRecord(documentObject) {
  if (documentObject?.format !== "vwuai-conversations" || documentObject.version !== 1) {
    throw new Error("This is not a supported VwuAI conversation export.");
  }
  if (!Array.isArray(documentObject.conversations) || documentObject.conversations.length > 500) {
    throw new Error("The import contains an unsupported conversation list.");
  }
  const seenIds = new Set();
  const validated = documentObject.conversations.map((conversation) => {
    if (!conversation || typeof conversation.id !== "string" || !conversation.id || conversation.id.length > 200) {
      throw new Error("An imported conversation has an invalid ID.");
    }
    if (seenIds.has(conversation.id)) throw new Error("The import contains duplicate conversation IDs.");
    seenIds.add(conversation.id);
    if (typeof conversation.title !== "string" || conversation.title.length > 80) {
      throw new Error("An imported conversation has an invalid title.");
    }
    if (!Array.isArray(conversation.messages) || conversation.messages.length > 5000) {
      throw new Error("An imported conversation has an invalid message list.");
    }
    const seenMessageIds = new Set();
    const messages = conversation.messages.map((message) => {
      if (!message || typeof message.id !== "string" || !message.id || message.id.length > 200) {
        throw new Error("An imported message has an invalid ID.");
      }
      if (seenMessageIds.has(message.id)) throw new Error("The import contains duplicate message IDs.");
      seenMessageIds.add(message.id);
      if (message.role !== "user" && message.role !== "assistant") {
        throw new Error("An imported message has an invalid role.");
      }
      if (typeof message.content !== "string" || message.content.length > 4000) {
        throw new Error("An imported message has invalid content.");
      }
      if (!["complete", "streaming", "error", "cancelled"].includes(message.status)) {
        throw new Error("An imported message has an invalid status.");
      }
      if (typeof message.timestamp !== "string" || Number.isNaN(new Date(message.timestamp).getTime())) {
        throw new Error("An imported message has an invalid timestamp.");
      }
      return {
        id: message.id,
        role: message.role,
        content: message.content,
        timestamp: message.timestamp,
        status: message.status === "streaming" ? "cancelled" : message.status,
        errorMessage: typeof message.errorMessage === "string" ? message.errorMessage.slice(0, 4000) : ""
      };
    });
    return {
      id: conversation.id,
      title: conversation.title,
      createdAt: typeof conversation.createdAt === "string" ? conversation.createdAt : new Date().toISOString(),
      updatedAt: typeof conversation.updatedAt === "string" ? conversation.updatedAt : new Date().toISOString(),
      messages
    };
  });
  return validated;
}

async function importConversations(file) {
  if (!file) return;
  if (file.size > 25 * 1024 * 1024) {
    showNotification("The import file is too large.");
    return;
  }
  try {
    const documentObject = JSON.parse(await file.text());
    const conversations = validateImportRecord(documentObject);
    if (!window.confirm(`Import ${conversations.length} conversation${conversations.length === 1 ? "" : "s"}? Existing conversations with matching IDs will be replaced.`)) return;
    await localDatabase.open();
    for (const conversation of conversations) await localDatabase.saveConversation(conversation);
    const restored = await localDatabase.getConversations();
    chatController.manager.restore(restored, chatController.manager.activeConversationId);
    chatController.render();
    await persistManagerState();
    showNotification("Conversation import complete.");
  } catch (error) {
    showNotification(error instanceof SyntaxError
      ? "The selected file is not valid JSON."
      : error instanceof Error ? error.message : "Conversation import failed.");
  } finally {
    elements.importConversationsInput.value = "";
  }
}

function openCpuModelPicker() {
  if (elements.settingsDialog.open) elements.settingsDialog.close();
  if (state.hfRepository && elements.huggingFaceGgufSelect.value) {
    void loadHuggingFaceGGUF();
    return;
  }
  if (elements.ggufFilesInput.files?.length) {
    void loadLocalGGUF();
    return;
  }
  const modelButton = document.querySelector("#modelButton");
  if (modelButton.getAttribute("aria-expanded") !== "true") modelButton.click();
  window.requestAnimationFrame(() => {
    elements.ggufFilesInput.scrollIntoView({ block: "center" });
    elements.ggufFilesInput.focus();
  });
}

async function requestPersistentStorage() {
  if (!navigator.storage?.persist) {
    showNotification("Persistent storage is not supported by this browser.");
    return;
  }
  try {
    const persisted = await navigator.storage.persist();
    showNotification(persisted ? "Persistent storage permission granted." : "Persistent storage permission was not granted.");
  } catch {
    showNotification("Persistent storage could not be requested.");
  }
}

async function clearLocalConversations() {
  if (!window.confirm("Delete all saved conversations from this browser? Export first if you need a backup.")) return;
  try {
    await localDatabase.clearConversations();
    chatController.manager.restore([], null);
    chatController.render();
    await refreshStorageEstimate();
    showNotification("Saved conversations cleared.");
  } catch (error) {
    showNotification(error instanceof Error ? error.message : "Local conversations could not be cleared.");
  }
}

initializeEvents({
  onToggleTheme: () => setTheme(state.theme === "dark" ? "light" : "dark"),
  onSetTheme: setTheme
});
state.activeRuntime = runtime;
renderRuntimeMonitor(runtime.status);
chatController.initialize().setRuntime(state.activeRuntime);
elements.exportConversationsButton.addEventListener("click", exportConversations);
elements.importConversationsButton.addEventListener("click", () => elements.importConversationsInput.click());
elements.importConversationsInput.addEventListener("change", () => importConversations(elements.importConversationsInput.files?.[0]));
elements.requestPersistentStorageButton.addEventListener("click", requestPersistentStorage);
elements.clearLocalDataButton.addEventListener("click", clearLocalConversations);
window.addEventListener("online", updateNetworkStatus);
window.addEventListener("offline", updateNetworkStatus);
elements.loadModelButton.addEventListener("click", loadSelectedWebLLMModel);
elements.unloadModelButton.addEventListener("click", unloadActiveModel);
elements.cancelModelLoadButton.addEventListener("click", cancelModelLoad);
elements.deleteWebllmCacheButton.addEventListener("click", removeActiveWebLLMCache);
elements.openCpuRuntimeButton.addEventListener("click", openCpuModelPicker);
elements.switchToCpuButton.addEventListener("click", openCpuModelPicker);
elements.loadLocalGgufButton.addEventListener("click", loadLocalGGUF);
elements.huggingFaceModelForm.addEventListener("submit", findHuggingFaceGGUF);
elements.loadHuggingFaceModelButton.addEventListener("click", loadHuggingFaceGGUF);
elements.directGgufDownloadForm.addEventListener("submit", submitDirectGGUFDownload);
elements.cancelGgufDownloadButton.addEventListener("click", cancelGGUFDownload);
elements.refreshInstalledModelsButton.addEventListener("click", renderInstalledGGUFModels);
elements.refreshModelCacheButton.addEventListener("click", refreshModelCache);
elements.memoryEnabledInput.addEventListener("change", async () => {
  const enabled = elements.memoryEnabledInput.checked;
  memoryManager.setEnabled(enabled);
  await localDatabase.putSetting("memoryEnabled", enabled);
  elements.memoryStatus.textContent = enabled ? "Memory is enabled." : "Memory is disabled.";
  await renderMemories();
});
elements.performanceModeSelect.addEventListener("change", async () => {
  state.performanceMode = elements.performanceModeSelect.value;
  await localDatabase.putSetting("performanceMode", state.performanceMode);
});
elements.runtimeModeSelect.addEventListener("change", async () => {
  state.runtimeMode = normalizeRuntimeMode(elements.runtimeModeSelect.value);
  await localDatabase.putSetting("runtimeMode", state.runtimeMode);
  try {
    const installedModels = await modelStorage.list();
    const selection = chooseRuntime(state.runtimeMode, {
      webGPUAvailable: state.capabilitiesChecked
        && document.querySelector("#gpuAdapterStatus").textContent === "Available",
      ggufModelAvailable: installedModels.length > 0
    });
    elements.modelStatus.textContent = selection.reason;
  } catch (error) {
    elements.modelStatus.textContent = error instanceof Error ? error.message : "Runtime preference was saved; installed model status is unavailable.";
  }
});
elements.contextWindowSelect.addEventListener("change", async () => {
  state.contextWindow = Number(elements.contextWindowSelect.value);
  await localDatabase.putSetting("contextWindow", state.contextWindow);
});
elements.cpuThreadsInput.addEventListener("change", async () => {
  state.cpuThreads = Math.min(32, Math.max(1, Math.floor(Number(elements.cpuThreadsInput.value) || 4)));
  elements.cpuThreadsInput.value = String(state.cpuThreads);
  await localDatabase.putSetting("cpuThreads", state.cpuThreads);
});
elements.languageModeSelect.addEventListener("change", async () => {
  state.languageMode = elements.languageModeSelect.value;
  chatController.setLanguageMode(state.languageMode, state.fixedLanguage);
  await localDatabase.putSetting("languageMode", state.languageMode);
});
elements.fixedLanguageSelect.addEventListener("change", async () => {
  state.fixedLanguage = elements.fixedLanguageSelect.value;
  chatController.setLanguageMode(state.languageMode, state.fixedLanguage);
  await localDatabase.putSetting("fixedLanguage", state.fixedLanguage);
});
elements.reasoningModeInput.addEventListener("change", async () => {
  state.reasoningMode = elements.reasoningModeInput.checked;
  chatController.setReasoningMode(state.reasoningMode);
  await localDatabase.putSetting("reasoningMode", state.reasoningMode);
});
["temperatureInput", "topPInput", "topKInput", "contextLimitInput"].forEach((id) => {
  elements[id].addEventListener("change", applyGenerationSettings);
});
elements.addMemoryButton.addEventListener("click", async () => {
  const text = elements.memoryInput.value.trim();
  if (!text) return;
  await memoryManager.addConfirmed(text, chatController.manager.activeConversationId);
  elements.memoryInput.value = "";
  await renderMemories();
});
elements.importKnowledgeButton.addEventListener("click", async () => {
  const file = elements.knowledgeFileInput.files?.[0];
  if (!file) return;
  try {
    const count = await knowledgeManager.importText(file.name, await file.text());
    elements.knowledgeStatus.textContent = `${count} chunk${count === 1 ? "" : "s"} indexed from ${file.name}.`;
  } catch (error) {
    elements.knowledgeStatus.textContent = error instanceof Error ? error.message : "Knowledge import failed.";
  }
});
elements.exportDatasetButton.addEventListener("click", async () => {
  try {
    const conversations = await localDatabase.getConversations();
    const jsonl = exportJsonl(conversations);
    const url = URL.createObjectURL(new Blob([jsonl], { type: "application/x-ndjson" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "vwuai-dataset.jsonl";
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    showNotification(error instanceof Error ? error.message : "Dataset export failed.");
  }
});
elements.clearMemoriesButton.addEventListener("click", async () => {
  if (!window.confirm("Delete all saved local memories?")) return;
  await memoryManager.clear();
  await renderMemories();
});
elements.modelSearchInput.addEventListener("input", () => loadModelCatalog(elements.modelSearchInput.value));
elements.webllmModelSelect.addEventListener("change", () => {
  state.selectedWebLLMModel = state.catalogModels.find((model) => model.id === elements.webllmModelSelect.value) ?? null;
  renderSelectedModelDetails();
  localDatabase.putSetting("selectedModel", state.selectedWebLLMModel?.id ?? null).catch((error) => {
    showNotification(error instanceof Error
      ? `The selected model preference could not be saved: ${error.message}`
      : "The selected model preference could not be saved.");
  });
});
elements.checkCapabilitiesButton.addEventListener("click", checkDeviceCapabilities);
initializeRouter(handleRoute);
setTheme(state.theme);
chatController.setMemoryManager(memoryManager);
registerServiceWorker();
updateNetworkStatus(false);
refreshStorageEstimate();
loadModelCatalog().finally(() => initializeLocalPersistence());
modelStorage.setActive(null)
  .then(renderInstalledGGUFModels)
  .catch((error) => {
    elements.installedGgufList.textContent = error instanceof Error
      ? error.message
      : "Installed model state could not be opened.";
  });
