# Changelog

- Clarified model language metadata in Model Center so users can distinguish catalog language tags from tested answer quality; models without Vietnamese listed are clearly marked as potentially unreliable for Vietnamese. Bumped the shell cache to v21.

## Unreleased

- Qwen3 now uses WebLLM's documented `extra_body.enable_thinking: false` mode to prevent private reasoning from consuming the answer token budget. Reasoning parsing now only consumes leading, matched tags and preserves unmatched literal/partial tags.
- Added a dynamic WebGPU device/buffer preflight, adapter limit/device diagnostics, structured runtime errors, and worker request idle timeouts. Recognized device/buffer failures reset the worker and AUTO may switch to an installed GGUF model without replaying the interrupted prompt.
- Expanded output checks for malformed Unicode/control characters and foreign scripts, excluding code blocks and URLs. This detects corruption/script mismatch but does not claim semantic fluency validation.
- Updated the shell cache to v22.
- Improved language detection and translation intent handling. Exact keyword matching replaces substring matching, short follow-up messages can retain the previous reply language, explicit translation targets are detected, and generated text is checked for an incompatible language script.
- Added translation intent directives to chat context so source/target language, code, URLs, numbers, names, and technical terms are preserved.
- Added AUTO/GPU/CPU runtime preference. AUTO prefers WebGPU when the browser provides an adapter, selects an installed GGUF/WASM model when WebGPU is unavailable, and can switch to installed CPU weights after recognized GPU failures without replaying the interrupted prompt.
- Capped consecutive WebGPU initialization/resource failures and added error categories for device loss, buffer mapping, validation, and resource exhaustion. A successful model load resets the consecutive-failure counter.
- Added GGUF v2/v3 header and bounded metadata inspection, tokenizer/architecture checks, shard-set validation, and advisory file-plus-KV-cache estimates. Runtime compatibility remains unverified until Wllama successfully loads the model.
- Added streaming HTTPS GGUF download to OPFS, CORS/Range checks, resume on retry where the server exposes byte ranges, cancellation, progress/speed, HTML rejection, URL/private-host checks, and incremental SHA-256 verification.
- Added an OPFS model store with IndexedDB metadata, activation, size/source information, per-model deletion, and stream-based local GGUF installation. Local upload can still run for the current session when persistent storage is unavailable.
- Refactored the top-bar model picker into a mobile Model Center with a one-button WebLLM install action, direct URL and Hugging Face GGUF import, installed-model controls, and Advanced Settings for context and CPU threads.
- Expanded best-effort device profiling for reported CPU architecture/cores/memory, WebGPU adapter features/limits, WASM SIMD, and cross-origin-isolated threading. Unknown browser values remain unknown; RAM/VRAM fit is advisory and risky loads require confirmation instead of being silently blocked.
- Updated the shell cache to v19 and added focused runtime, GGUF, resume, checksum, and device-profile regression tests.
- Hardware limitation: this environment cannot run genuine WebGPU or Wllama inference on Snapdragon, MediaTek, or laptop GPUs. `TEST_REPORT.md` records those device tests as not run rather than inferred from browser mocks.
- Added centralized system prompt and bounded conversation context assembly.
- Added configurable temperature, top-p, top-k, penalties, stop sequences, and repetition protection.
- Added resource plans for ECO, BALANCED, and PERFORMANCE modes.
- Added GGUF `n_ctx` and thread options.
- Added IndexedDB memory and knowledge stores with migration from database version 1.
- Added memory view, add, delete, clear, enable, and restore controls.
- Added language detection, NFC normalization, validation, and translation prompt foundations.
- Added text knowledge import and local retrieval.
- Added JSONL dataset export.
- Added external pinned runtime/wasm cache support.
- Added license and hardware-tier catalog metadata.
- Added pinned Qwen3 0.6B/1.7B multilingual and SmolLM2 360M model options.
- Added opt-in, language-aware Wikipedia search that sends only the current query.
- Added automatic/fixed reply-language settings, dictionaries, and careful-answer guidance.
- Added worker reset for recognized WebGPU device-loss errors, SmolLM EOS handling, and repeated-output protection.
- Added a synchronous generation gate to reject overlapping chat sends.
- Fixed saved WebLLM model selection and the top-bar model label; model choices now persist immediately.
- Repetition-triggered cancellation now explains why output was stopped.
- Updated the service worker to install fresh versioned shell assets and prefer its release cache, avoiding stale browser HTTP-cache modules.
- Opening the model picker no longer starts unnecessary remote model-cache checks; cache inspection remains available from its explicit control.
- WebGPU errors now clarify that a browser/runtime failure alone does not diagnose physical GPU damage and point to the manual GGUF/WASM alternative.
- Added best-effort Android Qualcomm Adreno detection to stop known-risk WebLLM loads before downloading/initializing a model.
- Passed the selected ECO/BALANCED/PERFORMANCE context window to WebLLM so lower-context plans can reduce allocation where the model supports it.
- Added `GPU_RUNTIME_AUDIT.md` documenting the full runtime trace, matching upstream report, resource-gating gaps, inventory, and verification limits.
- Filtered Wikipedia search queries and results for topic relevance before adding evidence or citations to a response.
- Added a streaming parser that moves model `<think>`/`<analysis>` output into a separate collapsed reasoning panel, excludes it from later conversation context, and migrates legacy saved responses on restore.
- Strengthened per-turn reply-language instructions so retrieved sources and prior English answers do not change the requested language.
- Removed the Android Qualcomm/Adreno WebLLM block; affected adapters now receive a compatibility warning and are allowed to try inference.
- Added a runtime-aware CPU/GPU settings table and a direct GGUF/WASM fallback control after WebGPU errors. CPU/GPU usage percentages remain unavailable because browser APIs do not expose per-tab utilization.
