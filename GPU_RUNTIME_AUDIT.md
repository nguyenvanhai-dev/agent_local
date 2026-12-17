# WebGPU / AI Runtime Audit

## Result

The recurring `GPUBuffer.mapAsync: A valid external Instance reference no longer exists` / WebGPU device-loss error is much more consistent with an Android WebGPU driver/runtime incompatibility (or GPU resource exhaustion) than with a physically damaged GPU.

The Xiaomi 12T Pro uses a Qualcomm Snapdragon 8+ Gen 1 / Adreno 730 GPU. WebLLM's upstream issue [#836](https://github.com/mlc-ai/web-llm/issues/836) reports the same `A valid external Instance reference no longer exists` and `VK_ERROR_DEVICE_LOST` signatures on Android Qualcomm Adreno devices. The report found the failure in WebLLM's GPU shader/kernel path, including during initialization, across different model sizes and context settings. The issue remains open; its tested WebLLM version was 0.2.84, so it is strong matching evidence, not proof that this exact handset and v0.2.89 have the identical defect.

## Runtime trace

1. `JS/app.js` loads the WebLLM runtime when the user explicitly loads a model.
2. `JS/AI/runtime.js` starts `JS/AI/inference-worker.js` and serializes initialize/load/generate requests.
3. The worker requests a WebGPU adapter, imports pinned `@mlc-ai/web-llm@0.2.89` from `esm.run`, then asks the WebLLM engine to load the selected model.
4. WebLLM allocates GPU resources and runs compiled WebGPU kernels. Its v0.2.89 engine source listens to `GPUDevice.lost` and unloads pipelines on device loss.
5. If generation throws a recognized lost-device error, the app classifies it and terminates the worker, clearing its runtime/model state. This cleans up the failed instance but does not repair the browser's GPU driver or WebLLM's Adreno kernel path.
6. Retrying creates a new worker and a new WebLLM engine on the same browser/driver, so the same failure can recur. WebLLM and GGUF are separate engines; the app does not automatically fall back to GGUF.

## Findings in the application

- **Primary compatibility gap:** Android/Adreno was not screened before WebLLM model initialization. The app could repeatedly attempt a runtime/model combination implicated by the matching upstream issue.
- **Repeated retry guidance was ineffective:** The prior error message suggested reloading and trying another model, although upstream reports indicate changing precision/model size/context may not avoid the Adreno failure.
- **No automatic fallback:** GGUF/WASM is available only through the separate model manager flow. A WebLLM failure cannot switch runtimes safely or automatically.
- **Memory gating is coarse:** `JS/AI/resource-estimator.js` blocks estimates above 700 MB only when `navigator.deviceMemory` classifies the device as `low`. An Android browser reporting 8 GB can bypass that gate even though Android shares system RAM with the GPU and its usable GPU budget is lower and dynamic.
- **Runtime context plan was not passed to WebLLM:** `JS/app.js` computed a performance plan, but previously `LocalAIRuntime.loadModel()` and `inference-worker.js` passed only the model ID to `engine.reload()`. This audit now forwards `context_window_size` from ECO/BALANCED/PERFORMANCE to WebLLM's supported `reload(modelId, chatOpts)` API, so ECO's 2048-token window can reduce allocation. Upstream issue #836 reported the Adreno failure across context settings, so this is a memory-pressure mitigation, not a fix for the driver/kernel compatibility issue.
- **The size estimate is not a guarantee:** The pinned registry estimates Qwen3 0.6B at 1403.34 MB, Qwen3 1.7B at 2036.66 MB, and SmolLM2 360M at 376.06 MB. The upstream Adreno report says the error occurred across different model sizes, so a smaller model may reduce memory pressure but is not a proven fix for this driver/runtime issue.
- **Classification and cleanup are otherwise present:** The app recognizes both the external-Instance signature and common device-lost text; the WebLLM runtime tears down the worker for these errors. The recurring error is therefore not evidence that the worker is intentionally left running with the same invalid GPU buffer.

## Changes made in this audit

- Added adapter inspection to block WebLLM initialization when an Android adapter identifies itself as Qualcomm/Adreno. The message explains that this is a runtime compatibility limitation and points to GGUF/WASM.
- Updated Android device-loss guidance to discourage repeated retries of the same WebLLM model/browser and clarify that the error is not a hardware diagnosis.
- Passed the selected resource plan's context window through `LocalAIRuntime` into WebLLM's documented reload options.
- Added regression cases for Android Adreno detection, a non-Android adapter, and Android browsers that conceal adapter details.
- Existing source already reset the WebLLM worker on recognized device loss; this audit retains that cleanup behavior.

The hardware gate relies on adapter metadata that browsers may hide. When Android adapter details are unavailable, the runtime cannot reliably identify the GPU in advance; a later device-loss message now gives the Android-specific warning instead.

## Repository inventory

The audited checkout had 60 tracked files before the compatibility guard was added: 41 JavaScript files (including the service worker), 4 `.mjs` tests, 5 CSS files, 3 JSON files, 4 Markdown documents, and 3 other assets/configuration files. Source is grouped as follows:

- `JS/AI/`: device capability, generation configuration, WebLLM and GGUF workers/runtimes, GPU error classification/adapter compatibility, model catalog, and resource estimates.
- `JS/Chat/`: chat controller, conversation manager, generation gate, message renderer, repetition guard, and streaming state.
- `JS/Language/`: language configuration, detector, normalizer, validator, four dictionaries, and translation prompt builder.
- `JS/Memory/`: memory schema, store, manager, retrieval, and summary.
- `JS/Knowledge/`: text chunker, local lexical embeddings, and knowledge manager.
- `JS/Search/`, `JS/Storage/`, `JS/FineTuning/`: optional Wikipedia search, IndexedDB persistence, and JSONL export.
- `JS/app.js`, `JS/config.js`, `JS/events.js`, `JS/router.js`, `index.html`, `CSS/`, `Data/`, `sw.js`, `manifest.json`: application boot, UI, settings, styles, catalogs, and offline shell.
- `tests/`: P1/P2, P3, P4-P10, and local AI regression suites.

The inventory also checked static JavaScript selectors against `index.html` and service-worker shell asset paths against the filesystem; no missing IDs or listed shell files were found.

## Verification and limits

- All JavaScript syntax checks, existing test suites, JSON parsing, static selector checks, and service-worker asset checks passed in the audit environment.
- A headless browser VM can exercise the UI and mock chat responses, but it exposes no GPU adapter. The environment also cannot reach the pinned CDN/model source, so it cannot reproduce or confirm real WebLLM/Adreno inference.
- This audit does not establish that the handset GPU is healthy or faulty. A physical GPU issue should be suspected only if unrelated graphics workloads also fail outside this app/browser.
