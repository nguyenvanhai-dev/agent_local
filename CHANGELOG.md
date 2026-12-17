# Changelog

## Unreleased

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
