# VWU AI Implementation Report

## Implemented

- P1-P10 source modules and UI integrations were added incrementally after the P0 audit.
- P1 core context, system prompt, sampling, stop, and repetition handling.
- P2 resource plan and GGUF context/thread configuration.
- P3 IndexedDB memory, summaries, retrieval, and controls.
- P4 catalog metadata improvements and runtime separation.
- P5 language and translation foundations.
- P6 adaptive capability and performance-mode foundations.
- P7 application-shell and pinned runtime cache handling.
- P8 persisted settings for generation, performance, memory, and storage.
- P9 local knowledge chunking, embeddings, and retrieval.
- P10 JSONL dataset export for external workflows.
- Follow-up stability work adds WebGPU device-loss classification/reset, SmolLM EOS handling, repeated-output protection, and synchronous duplicate-send prevention.
- Follow-up language/search work adds multilingual model choices and chat language guidance, plus explicitly opt-in Wikipedia search for only the current message.
- Language audit fix adds exact-word script-aware detection, previous-language hints for short follow-ups, explicit translation-target parsing, stronger response-language instructions, and post-stream script-mismatch warnings. `buildTranslationPrompt` is now accompanied by chat-context translation directives rather than remaining an unused helper.
- Audit fixes synchronize and immediately persist the selected WebLLM model, identify repetition-triggered stopping, avoid unsolicited runtime cache checks, improve WebGPU error guidance, and force service-worker updates to use the new versioned shell cache.
- GPU audit traced the repeated Android device-loss signature to a strong match with the still-open WebLLM Qualcomm Adreno issue #836; added best-effort adapter gating for Android Adreno/Qualcomm and documented the evidence in `GPU_RUNTIME_AUDIT.md`.
- Fixed a related configuration gap: selected resource-plan context windows now reach WebLLM's `reload()` options instead of being silently ignored.

## Validation

- JavaScript syntax checks pass for all source files.
- P1/P2 core tests pass.
- P3 memory core tests pass.
- P4-P10 core tests pass.
- Browser smoke test verified the chat/settings UI, language and search controls, model catalog rendering, and settings panels without console errors.
- At a 390px mobile viewport, the page has no horizontal overflow.
- A Linux headless Chrome VM test streamed a deterministic mock-runtime answer through the actual chat controller and rendered it as a completed assistant response.
- A separate mock-stream test confirmed repeated punctuation is cut off, abort is sent once, and the UI explains that repetition triggered the stop.
- Persisted model selection, top-bar label, and service-worker v14 cache contents were verified across reload.
- Attempting a real WebLLM load in the VM correctly reported that no WebGPU adapter was available; this VM also could not resolve the pinned `esm.run` runtime host.
- Android Adreno adapter-gating tests pass for exposed Qualcomm/Adreno metadata; generic desktop and metadata-hidden Android cases remain allowed by the gate.
- A runtime-worker mock test verifies the selected 2048-token ECO context window is sent with WebLLM model-load requests.

## Known limitations

- Live WebGPU/WebLLM download and streamed inference were not tested because no GPU adapter was available.
- GGUF Wllama load and model behavior were not tested with real weights.
- The VM has no GGUF model file and cannot reach the pinned runtime CDN, so it could not verify genuine GGUF inference or a real model-generated answer.
- Adapter metadata can be hidden by a browser, making the Android/Adreno pre-load gate best-effort rather than guaranteed.
- Language detection and translation are foundations; semantic translation still requires a compatible local model.
- Catalog language tags indicate intended support, not measured Vietnamese quality; no model inference benchmarks were run.
- Wikipedia search was not tested against the live API; it requires network access and sends the current user query only when explicitly selected.
- GPU error reset handling is best-effort for recognized device-loss signatures and cannot ensure browser/driver recovery.
- KV-cache and VRAM estimates are advisory, not guaranteed compatibility.
- RAG embeddings are lightweight lexical vectors, not a full transformer embedding model.
- LoRA/QLoRA training is external and not implemented in GitHub Pages.
- Offline model weights require an initial network download and browser cache support.

## Local platform upgrade (2026-12-17)

### Changes in this update

- **P1 Runtime:** added persisted AUTO/GPU/CPU preference; AUTO uses a browser-provided WebGPU adapter for WebLLM when available, otherwise uses an installed GGUF/WASM model. After recognized WebGPU device-loss, unavailable-adapter, or resource errors, AUTO may load a separately installed GGUF model. It does not convert/retry the interrupted chat prompt. Consecutive GPU failures are capped at two before a page reload is required; a successful model load resets the counter.
- **P2 GGUF validation/resources:** validates GGUF v2/v3 magic/version/header, bounded metadata, `general.architecture`, tokenizer vocabulary, and complete numbered shard sets. Reports runtime compatibility as unknown until Wllama actually loads the weights. Estimates file bytes plus FP16 KV-cache bytes only when layer/head metadata is available; runtime overhead, allocator fragmentation, and device-shared memory are excluded. Approximate low-memory warnings ask for confirmation rather than claiming exact available RAM/VRAM.
- **P3 Downloader:** added HTTPS-only streaming downloads to OPFS, Range-based retry/resume when supported, CORS/network error reporting, content-type and GGUF magic checks, progress/speed, cancellation, optional incremental SHA-256 verification, and checks against local/private hostname and literal-IP patterns including redirects. No full model is Base64-encoded or assembled in JavaScript memory.
- **P4 Storage:** stores installed GGUF files in OPFS and records source, format version, size, validation metadata, and active selection in a separate IndexedDB database. Local uploads stream into OPFS; if persistent storage is unavailable they remain loadable for the current session with an explicit warning. Installed GGUFs can be activated and removed.
- **P5 UI:** the model picker is a mobile Model Center with one-click WebLLM load/install, GGUF upload, Hugging Face selection, direct URL/checksum download, progress/cancel controls, and installed-model management. Settings now persist runtime preference and Advanced Settings for context and CPU/WASM threads.
- **P6 Device profile:** reports browser-exposed CPU architecture/cores/device-memory estimate, WebGPU features/limits, WASM SIMD, cross-origin-isolated threading, and a cautious model recommendation. Hidden values are reported as unavailable.
- **P7 Cache:** bumped the application shell to v22 and included the new first-party runtime/model-management/language modules.

### Modified/added files

- Modified: `CHANGELOG.md`, `CSS/components.css`, `Data/app-config.json`, `Data/model-catalog.json`, `GPU_RUNTIME_AUDIT.md`, `IMPLEMENTATION_REPORT.md`, `JS/AI/device-capability.js`, `JS/AI/gguf-inference-worker.js`, `JS/AI/gpu-error-classifier.js`, `JS/AI/model-catalog.js`, `JS/AI/resource-estimator.js`, `JS/AI/runtime.js`, `JS/app.js`, `README.md`, `index.html`, `sw.js`, `tests/p1-p2-core.test.mjs`.
- Added: `JS/AI/gguf-downloader.js`, `JS/AI/gguf-validator.js`, `JS/AI/model-storage.js`, `JS/AI/runtime-mode.js`, `JS/AI/sha256.js`, `TEST_REPORT.md`, `tests/runtime-model-center.test.mjs`.

### Limitations and honest status

- No GGUF model weights, real WebGPU adapter, Android device, or physical laptop test target was available. Snapdragon 8+ Gen 1/Adreno 730, Dimensity 800/Mali-G57, low-memory Android, and laptop CPU/GPU runtime tests remain **not run**.
- The curated catalog still contains verified WebLLM entries only. No GGUF model was promoted into the default library because this environment could not verify an actual GGUF repository's license, immutable revision, file size, and Wllama runtime compatibility. GGUF remains available through validated custom upload, Hugging Face discovery, and direct HTTPS URL.
- Browser APIs cannot give reliable free RAM/VRAM or per-tab CPU/GPU percentages. Resource estimates are lower bounds/advisories, not load guarantees.
- Automatic CPU fallback requires a separately installed GGUF model. It loads for subsequent turns; it does not silently replay a partially generated assistant response.
- Direct GGUF download requires OPFS, cross-origin CORS access, and a server with range support for resume. Servers that hide Range headers, return HTML, or omit CORS are reported as failed. Upload inference may still work without persistent OPFS.
- Browser code cannot reliably resolve or police arbitrary DNS records; hostname/IP checks are not a defense against every DNS-rebinding or compromised public host. Users should download models only from trusted sources.
- A shard set can be uploaded together. Selecting one shard from a split repository is rejected as incomplete; the app does not download all shards as one atomic operation yet.
- Model architecture/tokenizer metadata is checked, but only the actual pinned runtime load can confirm support. Unknown or rejected architectures are not labeled compatible.

For exact validation results, see `TEST_REPORT.md`.

## Critical model stability audit (2026-12-17)

### Findings based on source evidence

- **Qwen3 language/termination:** the catalog IDs for Qwen3 0.6B and 1.7B match the entries in the pinned WebLLM `v0.2.89` prebuilt configuration, including their matching Hugging Face model repositories and WebGPU model-library names. This rules out a local catalog ID typo, but does not independently verify cached bytes or tokenizer integrity.
- **Qwen3 thinking default:** WebLLM's Qwen3 example for `v0.2.89` explicitly states thinking is enabled by default and demonstrates `extra_body: { enable_thinking: false }`. The local worker did not pass this option, while chat limited generation to 1024 tokens. Long internal thinking could therefore use the available budget before a user-facing answer. Qwen3 requests now disable thinking through the documented API. This is a source-supported correction, not proof it caused every reported garbled response.
- **Recent-change scope:** commit `f152ed2` changed language intent/prompt directives and output checks; it did not change model IDs, generation sampling, the inference worker, or the stream parser. The earlier runtime upgrade added adapter presence checks but did not request a WebGPU device or test buffer allocation, and worker requests had no idle timeout. Neither gap alone identifies which device/browser component failed.
- **GPU root-cause limit:** no diagnostic logs from the Reno 4Z or Xiaomi 12T Pro were available. The exact physical GPU/driver failure is therefore **undetermined**. The preflight now tests a small storage buffer and queue submission and records exposed limits; it is deliberately not treated as proof that multi-gigabyte model allocations or shader compilation will succeed.

### Stability changes

- Qwen3 WebLLM requests pass the documented thinking-mode option; non-Qwen models keep their previous request behavior.
- Reasoning parsing only strips matched reasoning tags at the start of a response. Unmatched closing tags, literal tags after answer text, and incomplete trailing tag text are preserved; an unclosed reasoning block remains separated rather than being silently reclassified as answer prose.
- WebGPU initialization now requests a device, allocates/writes a 256-byte validation/storage buffer, waits for queue completion, checks validation/device-loss errors, records available limits/features and WebLLM GPU binding/vendor information, then destroys the probe resources. This is a capability smoke probe, not a model-specific memory guarantee.
- Worker requests now have idle timeouts (90 seconds for initialization and up to 300 seconds for model/generation operations). A timeout terminates the worker and rejects pending requests; it does not auto-replay a prompt. Recognized device, buffer, and resource failures reset the worker and can use the existing AUTO-to-installed-GGUF fallback.
- Output checking now catches malformed Unicode/control characters and substantial foreign-script output while excluding code blocks and URLs. It cannot determine semantic nonsense written in the expected script, and it does not automatically retry or make repeated inference requests.

### Per-model result

| Model | Source/config check | Code-path regression | Real model inference |
|---|---|---|---|
| Qwen3 0.6B Q4F16 | ID and associated model-library entry match WebLLM v0.2.89 prebuilt config | GPU probe/error/timeout and Qwen request behavior covered by mocks | **Not run**; no physical GPU or downloaded weights available |
| Qwen3 1.7B Q4F16 | ID and associated model-library entry match WebLLM v0.2.89 prebuilt config | Qwen thinking disabled; parser and output checks covered by tests | **Not run**; Vietnamese quality and tokenizer/weight bytes not measured |

### Changed files for this audit

`CHANGELOG.md`, `IMPLEMENTATION_REPORT.md`, `JS/AI/generation-config.js`, `JS/AI/inference-worker.js`, `JS/AI/runtime.js`, `JS/AI/webgpu-compatibility.js`, `JS/Chat/streaming.js`, `JS/Language/core/language-validator.js`, `JS/app.js`, `sw.js`, `tests/local-ai-regressions.test.mjs`.

### Upstream references checked

- [WebLLM v0.2.89 Qwen3 example](https://github.com/mlc-ai/web-llm/blob/v0.2.89/examples/qwen3/src/qwen3_example.ts)
- [WebLLM v0.2.89 Qwen3 request example](https://github.com/mlc-ai/web-llm/blob/v0.2.89/examples/simple-chat-ts/src/simple_chat.ts)
- [WebLLM v0.2.89 model configuration](https://github.com/mlc-ai/web-llm/blob/v0.2.89/src/config.ts)

## Cross-device repeated-output investigation (2026-12-17)

### Evidence from the user screenshot and source trace

- The assistant bubble contains repeated `!` characters and the UI message **“Stopped after detecting repetitive output.”** This is the chat controller's repetition guard response: the model stream emitted the characters first; after the repeated-punctuation threshold was reached, the client called `abortGeneration()`. The guard is a detector/stopper, not the generator and not a GPU error.
- The screenshot's DevTools `Unchecked runtime.lastError: The message port closed before a response was received` and `Could not establish connection. Receiving end does not exist` messages do not match any repository source string or `chrome.runtime` call. They are consistent with an extension messaging port closing; they are not evidence of WebGPU failure. The app should be diagnosed from its own structured `local-ai-*` logs/runtime status instead.
- The same output across PC and different mobile GPU families points away from a single Adreno/ARM driver as a sufficient explanation. The screenshot identifies the selected model as Qwen3 0.6B, but provides no WebGPU `device.lost`, buffer allocation, worker crash, or shader error. Therefore the source of the *first malformed model output* cannot be identified as a hardware failure from this image.
- The page DOM includes the text `A new VwuAI release is ready. Reload to update.` The app emits this notice when a new service-worker release installs. Its presence is evidence that the tab encountered a newer release; because the page JavaScript is not replaced in-place, reload the page to ensure it is using the newest code. The notice itself does not identify why the model emitted punctuation.
- Source tracing found a confirmed secondary prompt-history defect that explains why retries in the shown conversation could continue failing: the caller removes non-complete assistant messages, but the old context builder still retained every user message. After cancelled generations this produced consecutive unanswered user turns in later Qwen prompts. The code now discards those orphaned historical user turns and includes only complete adjacent user/assistant pairs plus the current user turn. Existing saved conversation records are untouched.

### Updated files and verification

- `JS/AI/generation-config.js`: preserve valid turn pairs and the latest pending user message; discard unanswered prior turns.
- `JS/Chat/chat-controller.js`: emit output-guard/validation diagnostics with model ID, language, reason, and character count only; no prompt or generated text is logged.
- `tests/p1-p2-core.test.mjs`: regression cases for conversations with repeated cancelled turns and mixed complete/unanswered turns.
- `CHANGELOG.md`, `TEST_REPORT.md`, and `sw.js` updated; shell cache is v24.
- Re-ran all five regression suites, JavaScript syntax checks, JSON parsing, and `git diff --check` after this fix; they passed. The service-worker shell asset list was also checked for missing files. The browser smoke noted in `TEST_REPORT.md` was run earlier on shell v22 and was not repeated for this follow-up. None of these checks reproduces the model's original bad output.

### Root-cause boundary

The confirmed defect amplifies subsequent failures but does not explain the first string of exclamation marks. The browser-extension console errors are unrelated to WebGPU based on available evidence. Determining the initial bad generation still requires the app's own `local-ai-output-guard` event and runtime worker logs for one reproduction, especially model ID, operation/error code, WebGPU probe status, and whether the app was reloaded after the release notice. No actual model inference was available in this environment, so no root cause is claimed for the first malformed output.

## Follow-up: answer focus and invalid-output handling

- Context filtering now also excludes `cancelled`, `error`, and `streaming` messages inside `buildContextMessages`, so correctness no longer depends on callers pre-filtering status. The current unanswered user turn is preserved; only adjacent completed user/assistant pairs are included as history.
- System and turn-level language instructions now explicitly answer the main question first, stay on topic, and state uncertainty rather than guessing.
- A response that is empty, repeatedly malformed, or fails the existing language/script validator receives at most one retry with lower temperature/top-p/top-k and a stronger direct-answer instruction. If the retry still fails, the partial/invalid text is removed and a localized error is shown; the failed turn remains excluded from future context. A user-requested stop is not retried.
- Added mock-runtime regressions for wrong-language retry, repetition retry, bounded retry failure, manual stop, and topic/language instruction composition. These verify control flow only; they do not measure factual accuracy or real model output quality.
- This app can constrain prompt and reject limited detectable output failures, but cannot algorithmically guarantee that a local model's factual answer is correct or on-topic. Real inference with the target model/device and review of its answer are still required.
