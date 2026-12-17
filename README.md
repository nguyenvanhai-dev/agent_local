# VwuAI

VwuAI is a static, browser-based local AI chat application. WebLLM runs model inference in a dedicated Web Worker using WebGPU. Chat messages and inference stay in the browser; the app has no backend and does not call an inference API.

## Run locally

Serve this directory with any static file server, then open its `http://localhost` URL. ES modules and service workers require a secure context; GitHub Pages provides HTTPS.

## Deploy to GitHub Pages

1. Push the project to a GitHub repository.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the `main` branch and `/ (root)`, then save.
5. Open the published Pages URL. All application files use relative paths, so the site also works under a repository subpath.

The service worker caches the application shell for offline loading after the first successful visit. GitHub Pages serves the site over HTTPS, as required for service workers.

## Local models

- The model manager lists verified WebLLM models from the official WebLLM `0.2.89` prebuilt configuration. That pinned version loads as a browser ES module from `esm.run` inside the inference worker.
- Model files are downloaded from Hugging Face when you choose **Load model**. Download sizes are shown only when verified; browser storage estimates do not guarantee capacity.
- GGUF models use the separate `@wllama/wllama` `4.1.0` WebAssembly runtime, loaded from pinned browser module and WASM URLs in its worker. Select local `.gguf` files (including complete numbered shard sets), or find a public Hugging Face repository and choose one of its GGUF files.
- The Hugging Face lookup confirms that a public repository and GGUF file exist; it cannot establish that the model architecture, tokenizer, or file will load. The GGUF runtime checks compatibility while loading and reports failures. Private/gated repositories are not supported.
- GGUF and WebLLM use different runtimes; only one model is kept active when switching between them. The model manager can inspect and remove cached artifacts where the runtime supports it.
- The catalog includes Qwen3 0.6B and 1.7B multilingual models for Vietnamese, Russian, English, and Simplified Chinese, plus a smaller SmolLM2 360M English-focused option. Published VRAM estimates are advisory; the Qwen3 0.6B estimate is about 1.4 GB.
- The first load requires an internet connection for the runtime and/or model files and can use substantial storage and GPU or system memory resources.
- WebGPU availability and model fit depend on the browser and device. Loading can fail on unsupported GPUs or when resources are insufficient. No model weights are included in this repository.
- WebLLM on Android Qualcomm Adreno is blocked when the browser exposes matching adapter details because of a reported device-loss compatibility issue. Some browsers hide GPU identity, so detection is best-effort; repeated WebGPU device loss on Android should be treated as a browser/driver/runtime compatibility problem first, not proof of hardware damage. Use a compatible GGUF/WASM model as the manual alternative.
- WebLLM and browser-managed caches may retain runtime/model artifacts, subject to browser storage policies. Conversation and setting data are stored separately in IndexedDB.

## Features and limitations

- Responsive light and dark chat interface with multi-conversation controls.
- Safe Markdown rendering, code copying/highlighting, timestamps, progressive local output, and a stop-generation control.
- Searchable verified WebLLM model catalog, model switching, progress and cancellation controls, public Hugging Face GGUF discovery, local GGUF import, and cache management.
- Model-aware stop markers, repeated-output protection, serialized generation requests, and worker reset after recognized GPU device-loss errors.
- ECO/BALANCED/PERFORMANCE context-window choices are applied when the selected WebLLM model supports context overrides; lower context may reduce memory use but does not work around the known Adreno kernel/driver issue.
- Automatic or fixed reply language settings for Vietnamese, English (US), Russian, and Simplified Chinese, plus a careful-answer mode. These settings guide the selected model; they do not guarantee language quality or factual accuracy.
- Optional Wikipedia search, enabled per message. When selected, the current query is sent to Wikipedia; conversation history is not included. Search requires internet access and is unavailable offline.
- User-triggered checks for WebGPU, workers, IndexedDB, OPFS, and estimated browser storage.
- The renderer supports common Markdown blocks and inline formatting, plus fenced code highlighting for common languages. Raw HTML is shown as text; tables and nested lists are not implemented.
- Conversations and settings persist in IndexedDB; imported model artifacts are managed separately by the runtime/browser.

All application code is static HTML, CSS, and JavaScript. No backend or production Node.js runtime is required. Inference runs locally in WebLLM or the optional GGUF WebAssembly runtime; runtime modules and model artifacts are fetched from their pinned CDN/Hugging Face distribution sources. The service worker caches the application shell, not external runtime modules or model weights.

## Upgrade modules

- P1 conversation context: centralized system prompt, bounded context assembly, generation sampling, model stop sequences, and repetition protection.
- P2 resource control: ECO/BALANCED/PERFORMANCE resource plans, context size, thread count, and safe pre-load capability checks.
- P3 memory: versioned IndexedDB stores for confirmed facts, uncertain records, summaries, deduplicated restoration, and user deletion.
- P4 model catalog: verified metadata, license metadata, and separate WebLLM/GGUF runtime selection.
- P5 language: Unicode NFC normalization, language detection, fixed/auto mode foundations, 12-direction translation prompt construction, and output validation.
- P6 adaptive runtime: device-tier and performance-mode guidance with lazy worker management and cancellation.
- P7 offline: versioned application-shell and pinned runtime-asset caching; model weights remain browser-cache managed.
- P8 settings: IndexedDB-backed performance, generation, context, memory, model, theme, and storage preferences.
- P9 knowledge: text import, local chunking, lightweight local embeddings, and source-aware context retrieval.
- P10 preparation: JSONL conversation dataset export for external LoRA/QLoRA training workflows.

## v1.0 local data and privacy

- Conversations and application settings are stored in IndexedDB under `vwuai-local`. Conversation messages are stored separately from model caches.
- Conversations are restored after reload. Export creates a validated JSON backup; import validates IDs, roles, timestamps, message limits, and the VwuAI export format.
- The Storage API estimate is informational only. Browser quotas, eviction, and persistent-storage permission are controlled by the browser.
- The service worker caches the static application shell for an offline application load. It does not cache external model weights or blindly cache large downloads.
- Hugging Face model downloads and pinned runtime module/CDN requests require network access. Private conversation text is not sent to those services. Hugging Face repository verification sends only repository identifiers; model downloads retrieve model files directly. The optional Wikipedia search sends only the current message query when explicitly enabled.
- Markdown is rendered with text nodes and a restricted syntax renderer. Raw HTML is not inserted into the DOM.

## Architecture

- `index.html` provides the semantic application shell and settings controls.
- `CSS/` contains modular layout, component, chat, theme, and responsive styles.
- `JS/Chat/` owns conversations, streaming state, and sanitized message rendering.
- `JS/AI/` owns capability detection, WebLLM, GGUF runtime workers, and model catalog validation.
- `JS/Language/` owns language detection, normalization, validation, dictionaries, and translation prompt construction; semantic translation depends on the selected local model.
- `JS/Search/` owns opt-in Wikipedia search and source formatting.
- `JS/Storage/local-database.js` owns the versioned IndexedDB schema and conversation/settings persistence.
- `JS/app.js` coordinates UI state and runtime integration.
- `sw.js` owns static application-shell caching and offline navigation fallback.

## Browser support and limitations

WebGPU support is browser/device dependent. Chromium-family browsers with WebGPU are the primary target. Firefox and Safari support varies and should be treated as limited until a local adapter is detected. Web Workers, IndexedDB, the Storage API, and HTTPS/localhost are required for complete functionality. GGUF support depends on `@wllama/wllama` compatibility and the specific GGUF architecture.

Qualcomm Adreno Android devices have a reported upstream WebLLM device-loss issue ([mlc-ai/web-llm#836](https://github.com/mlc-ai/web-llm/issues/836)) with errors including `A valid external Instance reference no longer exists` and `VK_ERROR_DEVICE_LOST`. This is a known software/runtime compatibility risk and does not by itself diagnose physical GPU damage. WebLLM failures do not automatically fall back to GGUF.

The browser smoke test verified the chat/settings UI, language and search controls, model catalog rendering, and mobile-width layout without console errors. The test environment did not provide a GPU adapter or successfully access pinned CDN modules, so actual WebLLM/WebAssembly model download and streamed inference could not be verified. No successful model test is claimed. GPU reset handling covers recognized device-loss errors but cannot guarantee recovery on every browser/driver.
