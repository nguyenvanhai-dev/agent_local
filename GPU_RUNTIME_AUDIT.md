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

- **Compatibility warning, not a device block:** The upstream report justifies warning Android Qualcomm/Adreno users, but not rejecting every matching adapter. The current runtime proceeds with WebLLM and reports the risk.
- **CPU fallback requires GGUF weights:** WebLLM and `@wllama/wllama` use separate runtimes and model formats. The settings/model manager now provides a direct CPU fallback action, but it cannot convert or reuse WebLLM weights; the user must provide a compatible GGUF model.
- **Utilization percentages are unavailable:** Browser APIs do not expose per-tab CPU/GPU load. Settings show the active runtime and which processor it uses, while displaying `—%` instead of inventing a measurement.
- **Memory reporting is advisory:** Web APIs do not expose reliable free system RAM or VRAM. Catalog/device estimates therefore produce a confirmation warning rather than a hard compatibility claim. GGUF minimum estimates add file size and FP16 KV cache only when required architecture metadata is available; runtime overhead, fragmentation, and GPU/system shared memory are not included.
- **Runtime context plan was not passed to WebLLM:** `JS/app.js` computed a performance plan, but previously `LocalAIRuntime.loadModel()` and `inference-worker.js` passed only the model ID to `engine.reload()`. This audit now forwards `context_window_size` from ECO/BALANCED/PERFORMANCE to WebLLM's supported `reload(modelId, chatOpts)` API, so ECO's 2048-token window can reduce allocation. Upstream issue #836 reported the Adreno failure across context settings, so this is a memory-pressure mitigation, not a fix for the driver/kernel compatibility issue.
- **The size estimate is not a guarantee:** The pinned registry estimates Qwen3 0.6B at 1403.34 MB, Qwen3 1.7B at 2036.66 MB, and SmolLM2 360M at 376.06 MB. The upstream Adreno report says the error occurred across different model sizes, so a smaller model may reduce memory pressure but is not a proven fix for this driver/runtime issue.
- **Classification and cleanup are otherwise present:** The app recognizes both the external-Instance signature and common device-lost text; the WebLLM runtime tears down the worker for these errors. The recurring error is therefore not evidence that the worker is intentionally left running with the same invalid GPU buffer.

## Changes made in this audit

- Initially added an Android Qualcomm/Adreno adapter block based on the upstream device-loss issue; the later user-requested change removed that block and retained only a warning.
- Updated Android device-loss guidance to clarify that the error is not a hardware diagnosis and point to a compatible GGUF/WASM CPU model.
- Added runtime-aware CPU/GPU roles and a CPU fallback action to Settings; actual processor utilization percentages remain unavailable in browser APIs.
- Follow-up platform work adds AUTO/GPU/CPU preference, a two-consecutive-GPU-failure retry cap, GGUF v2/v3 metadata and shard validation, streaming OPFS download/install, optional SHA-256 verification, and device capability profiling. AUTO may switch to a separately installed GGUF after recognized WebGPU failures; it does not replay the interrupted chat answer.
- Passed the selected resource plan's context window through `LocalAIRuntime` into WebLLM's documented reload options.
- Added regression cases for Android Adreno detection, a non-Android adapter, and Android browsers that conceal adapter details.
- Existing source already reset the WebLLM worker on recognized device loss; this audit retains that cleanup behavior.

The best-effort warning relies on adapter metadata that browsers may hide. When Android adapter details are unavailable, the runtime cannot reliably identify the GPU in advance; a later device-loss message still explains the compatibility risk and CPU/GGUF alternative.

## Current runtime selection and GGUF handling

- `AUTO` uses WebGPU when the browser supplies an adapter. It selects CPU/WASM when WebGPU is unavailable and a GGUF is already installed. On recognized device-loss/resource errors, it can attempt one separately installed GGUF runtime; a failed/partial answer is not replayed. A successful WebGPU model load resets the consecutive failure count.
- `GPU` selects WebLLM/WebGPU only. `CPU` requires a GGUF model and runs through the separate Wllama/WebAssembly worker. Switching formats never reuses or converts model weights.
- WebGPU failures are classified as device loss/buffer-map failure, validation error, unavailable adapter, or resource exhaustion. Two consecutive recognized GPU failures stop further attempts for that page session; reload is required for another deliberate attempt.
- GGUF inspection reads at most 16 MiB of header/metadata and requires format v2/v3, architecture and tokenizer metadata; numbered shard sets must be complete. This is a structural check, not a proof of runtime architecture support. Wllama must successfully load the weights before the app reports them loaded.
- URL downloads require HTTPS, browser CORS permission, a GGUF magic header, and non-HTML content. They stream into OPFS, support retry/resume when valid Range responses are exposed, and optionally verify an incremental SHA-256. A direct download is capped at 32 GiB; local upload has no such downloader cap.
- Model files are stored in OPFS and model metadata in a separate IndexedDB database. If OPFS is unavailable, local uploads can still be passed directly to the CPU runtime for the current page session, but cannot be installed persistently.
- No default GGUF model is registered: the test environment could not verify a specific repository's license, immutable revision, file size, and Wllama compatibility together. Hugging Face selection and custom HTTPS import remain available.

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
