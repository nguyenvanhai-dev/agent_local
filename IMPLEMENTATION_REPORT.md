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

## Validation

- JavaScript syntax checks pass for all source files.
- P1/P2 core tests pass.
- P3 memory core tests pass.
- P4-P10 core tests pass.
- Browser smoke test verified the chat/settings UI, language and search controls, model catalog rendering, and settings panels without console errors.
- At a 390px mobile viewport, the page has no horizontal overflow.

## Known limitations

- Live WebGPU/WebLLM download and streamed inference were not tested because no GPU adapter was available.
- GGUF Wllama load and model behavior were not tested with real weights.
- Language detection and translation are foundations; semantic translation still requires a compatible local model.
- Catalog language tags indicate intended support, not measured Vietnamese quality; no model inference benchmarks were run.
- Wikipedia search was not tested against the live API; it requires network access and sends the current user query only when explicitly selected.
- GPU error reset handling is best-effort for recognized device-loss signatures and cannot ensure browser/driver recovery.
- KV-cache and VRAM estimates are advisory, not guaranteed compatibility.
- RAG embeddings are lightweight lexical vectors, not a full transformer embedding model.
- LoRA/QLoRA training is external and not implemented in GitHub Pages.
- Offline model weights require an initial network download and browser cache support.
