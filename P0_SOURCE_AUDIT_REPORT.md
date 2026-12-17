# VWU AI - P0 Source Audit Report

## Baseline

- Audited repository: https://github.com/vwudev/agent_task
- GitHub main commit: `9cf2da67a3e53399abbc4227ae8cd4772031fdca`
- Source snapshot matches the uploaded archive; no archive/clone differences were detected.
- Commit title: `Complete P06 storage offline and release readiness`
- Baseline files: 28
- Baseline size: approximately 272 KB
- JavaScript syntax: all 12 JavaScript files pass `node --check`.
- Browser smoke test: static app loads through an HTTP server, all local modules return HTTP 200, and no application console errors were observed.
- Capability smoke test: IndexedDB, storage quota, and secure-local-host access were detected. WebGPU adapter was unavailable in the test browser, as expected for the environment.
- Backup: `/root/work/VWU_AI_P0_BACKUP.zip`
- Unmodified audit copy: `/root/work/agent_task-main.backup`

## Architecture Summary

- Static Vanilla JavaScript application with ES modules.
- WebLLM runtime in a dedicated Web Worker using WebGPU.
- Separate GGUF runtime and Worker using `@wllama/wllama`.
- IndexedDB for conversation and setting persistence.
- Cache Storage-based service worker for same-origin application-shell assets.
- Model catalog limited to two local WebLLM model entries.
- Existing UI, conversation manager, streaming renderer, and model/cache management are modular enough for incremental P1/P2 changes.

## Confirmed Findings

### P0-1. No centralized system prompt

- `Chat/chat-controller.js:115-140` sends ordinary conversation messages directly to the runtime.
- No system-role message or centralized prompt configuration exists.
- Priority: P1.

### P0-2. Conversation context is unbounded

- `Chat/chat-controller.js:122-124` sends every completed message in the active conversation.
- No `.slice(-N)` context window, token estimate, or model-specific context limit exists.
- Long chats can grow beyond model context and increase memory use.
- Priority: P1.

### P0-3. Sampling configuration is incomplete

- `JS/AI/inference-worker.js:176-180` supports only `max_tokens` and a fixed `temperature: 0.7`.
- `JS/AI/gguf-inference-worker.js:174-179` has the same fixed configuration.
- There is no `top_p`, `top_k`, repeat penalty, frequency penalty, stop sequences, or centralized generation settings.
- Priority: P1.

### P0-4. EOS and model-specific stop handling are missing

- Neither inference worker defines stop sequences or model-specific EOS handling.
- Repetition prevention currently relies only on model behavior and fixed sampling.
- Priority: P1.

### P0-5. Automatic repetitive-output protection is absent

- Streaming only appends model tokens and has no repetition detection or forced termination.
- Duplicate/submitted generation requests are mainly UI/runtime guarded; there is no prompt-level or post-generation repetition guard.
- Priority: P1.

### P0-6. Runtime fallback is manual, not automatic

- WebLLM is the default runtime and only initializes WebGPU.
- GGUF is a separate runtime selected by loading a local or Hugging Face GGUF model.
- No adaptive automatic WebGPU -> WASM fallback or hardware-tier selection exists.
- Priority: P2.

### P0-7. Resource estimates and safe model gating are insufficient

- Catalog entries contain a VRAM estimate for only two WebLLM models.
- No RAM estimate, KV-cache estimate, `n_ctx` configuration, or enforced pre-load resource gate exists.
- GGUF runtime support is discovered only after download/load failure.
- Priority: P2.

### P0-8. Model catalog and model licensing metadata are limited

- `Data/model-catalog.json` contains only Llama 3.2 1B Q4F16 and Q4F32 entries.
- It does not include the license, verified download size, GGUF catalog entries, or compatibility/fit fields needed for P4.
- Priority: P4.

### P0-9. Memory, language, RAG, and fine-tuning modules do not exist

- No `JS/Memory/`, `JS/Language/`, knowledge, embedding, LoRA, dataset, or agent-tool modules are present.
- This is expected at the current P06/P0 baseline, not a regression.
- Priority: P3/P5/P9/P10.

### P0-10. Offline cache scope is incomplete

- `sw.js` caches the same-origin application shell.
- External runtime modules and Hugging Face model weights are intentionally not cached by the service worker.
- The application shell can work offline after first load, but required runtime/model assets still require network access.
- Cache list has no model cache/version coordination or interrupted-download recovery.
- Priority: P7.

### P0-11. Persistence has a race-risk in state writes

- `persistManagerState()` calls `replaceConversations()`, which clears all conversations and writes them back through separate transactions.
- Debounced UI saves reduce overlap but do not serialize persistence requests.
- A second save or import operation can overlap a clear/write sequence and produce stale or partial state.
- Priority: P1/P8.

### P0-12. No application test suite or automated baseline exists

- No test framework or test files are present in the repository.
- Testing must be added for conversation context, IndexedDB, workers, offline reload, and model behavior.
- Priority: P1 onward.

## Positive Baseline

- IndexedDB schema and migration version are isolated in `JS/Storage/local-database.js`.
- Complete user/assistant message pairs are represented as separate message records and preserved across persistence.
- Streaming status includes complete, cancelled, error, and streaming states.
- User-request and worker-operation guards help prevent concurrent generation.
- GGUF validates shard count/names and GGUF magic before loading.
- Hugging Face repository lookup restricts public `.gguf` files and excludes known MMProj/LoRA/adapter names.
- The browser capability detector handles unsupported APIs and secure-context failures gracefully.
- Raw HTML is rendered as text, and the Markdown renderer avoids direct HTML insertion.
- Service worker activation removes older `vwuai-shell-*` caches.
- README clearly states that live model inference was not verified in the development environment.

## P1 Proposed Changes

1. Add a centralized system prompt and generation configuration module.
2. Add bounded context-window assembly using a configurable last-message slice.
3. Preserve ordinary storage format while keeping system prompt outside conversation records.
4. Add sampling parameters and model-specific stop/EOS configuration.
5. Add streaming repetition detection and a hard output limit.
6. Serialize IndexedDB conversation writes and make save/import operations atomic from the UI.
7. Add focused tests for duplicate requests, cancellation, context limits, and complete user/assistant pairs.

## P2 Proposed Changes

1. Add hardware and model resource estimation per runtime.
2. Configure GGUF `n_ctx` and KV-cache values by model/device tier.
3. Gate unsupported models and fail safely before load when resources are known to be insufficient.
4. Separate WebLLM and GGUF runtime selection from model selection.
5. Add explicit automatic fallback policy: WebGPU for supported devices, GGUF/WASM only when compatible, clear manual fallback otherwise.
6. Improve worker cancellation, unload cleanup, and lazy runtime loading.
7. Add controlled cleanup for active workers and cached resources.

## Validation Status

- Static source and syntax: passed.
- Browser shell load: passed.
- IndexedDB availability: available.
- Service worker registration: not fully exercised in P0 because the first browser session requires an update/reload cycle.
- WebGPU model loading: not tested; no adapter available.
- GGUF WASM loading: not tested; external runtime/model network access was not used.
- Hugging Face model lookup/download: not tested.
- Repetitive generation: not tested; no model runtime was available.
- Offline reload after cached assets: not completed.
