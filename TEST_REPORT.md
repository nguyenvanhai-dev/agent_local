# VWU AI Local Platform Upgrade — Test Report

Date: 2026-12-17

## Automated regression checks

| Test | Result | Coverage |
|---|---|---|
| `tests/local-ai-regressions.test.mjs` | PASS | Chat, language, search, repetition, Adreno handling, Qwen3 request overrides, WebGPU device/buffer probe failures, worker timeout, and reasoning-tag preservation |
| `tests/p1-p2-core.test.mjs` | PASS | Bounded conversation context, sampling, resource-plan warnings and confirmation gate |
| `tests/p3-memory.test.mjs` | PASS | Existing IndexedDB memory behavior |
| `tests/p4-p10-core.test.mjs` | PASS | Existing language, storage, knowledge, and export behavior |
| `tests/runtime-model-center.test.mjs` | PASS | Runtime choice, retry cap, GPU error classification, SHA-256 vectors, GGUF v3 metadata/header checks, incomplete shards, resource estimates, device profiler output, HTTPS/private-host rejection, fake OPFS streaming, Range resume, CORS/network error propagation |
| Qwen3 request mode | PASS (mock/source check) | Qwen3 uses WebLLM `enable_thinking: false`; other model IDs do not receive the Qwen override |
| WebGPU preflight | PASS (mock only) | Device creation, small storage buffer write/queue completion, limit capture, allocation failure, initialization failure, and simulated device loss |
| Worker request timeout | PASS (mock only) | Idle timeout terminates the worker and rejects the pending request with `REQUEST_TIMEOUT` |
| Cancelled-turn conversation context | PASS | Previous unmatched user messages after cancelled assistant turns are omitted; latest pending user and prior complete pairs are retained |
| Invalid/empty response recovery | PASS (mock runtime) | Empty or foreign-script first response is removed; one lower-sampling retry returns only the valid Vietnamese answer |
| Repetitive response recovery | PASS (mock runtime) | Repetition guard aborts the first attempt; one retry is allowed and its valid answer is retained |
| Retry limit and manual stop | PASS (mock runtime) | A second repeated output becomes a localized error without retaining malformed text; a user stop is not retried |
| Reasoning stream parser | PASS | Matched leading reasoning tags are separated; unmatched closing tags, literal tags after answer text, and incomplete trailing text are not discarded |
| Output integrity check | PASS (synthetic text only) | Foreign scripts, malformed Unicode/control characters detected; code and URLs excluded from checks |
| JavaScript syntax (`node --check` over `JS/` and `tests/`) | PASS | All tracked and added JavaScript modules |
| JSON parse (`Data/model-catalog.json`, `Data/app-config.json`) | PASS | Catalog and app configuration |
| HTML selector/ID check | PASS | All static app selectors exist; 130 HTML IDs are unique |
| `git diff --check` | PASS | No whitespace errors |

The download tests use a synthetic GGUF fixture and fake OPFS/fetch objects. They do not prove compatibility with real model weights or arbitrary servers.

## Browser smoke check

| Environment/check | Result |
|---|---|
| Chromium headless, local static server | PASS: app loaded; 5 WebLLM catalog entries rendered; no browser console errors |
| Mobile viewport 390 × 844 | PASS: document width remained 390px; no horizontal page overflow |
| Stability follow-up browser smoke (shell v22; prior run) | PASS at that revision: app and modules loaded at 390 × 844; Qwen3 thinking override, reasoning parsing, and foreign-script warning exercised; no browser console errors. Not repeated after context/retry changes. |
| Model Center controls | PASS: custom `.gguf` upload and HTTPS URL/checksum controls present |
| Model language guidance | PASS: Model Center displays catalog language tags and warns that Vietnamese quality is unverified or not listed |
| Settings UI | PASS: runtime mode, device profile, and Advanced Settings controls present |
| Browser capability check | PASS: harness reported one logical core, approximately 2 GB device memory, WASM SIMD, and no WebGPU adapter; app recommended a small CPU/WASM model. Browser emitted the expected `No available adapters` warning, with no application console errors. |
| Runtime mode preference | PASS: AUTO/GPU/CPU selector updates and IndexedDB persistence were exercised; stored preference restored to AUTO after the check |
| OPFS/IndexedDB install round-trip | PASS: Chromium smoke run saved/read a synthetic file, updated active metadata, rejected active deletion, then deactivated and removed it |
| Model loading/inference | NOT RUN: no real model weights or GPU adapter were available in the test harness |

## Device/runtime matrix

| Target | WebGPU inference | GGUF/WASM inference | Status |
|---|---:|---:|---|
| Snapdragon 8+ Gen 1 / Adreno 730 | Not run | Not run | Physical device unavailable |
| MediaTek Dimensity 800 / Mali-G57 | Not run | Not run | Physical device unavailable |
| Low-memory Android | Not run | Not run | Physical device unavailable |
| Laptop CPU | Not run | Not run | No real model/runtime inference test |
| Laptop GPU | Not run | Not run | No real GPU adapter/model test |

No hardware compatibility claim is made for those targets. Real inference, load/unload under memory pressure, interrupted downloads against Hugging Face, browser eviction, Android streaming, and real adapter recovery remain manual/device validation items.

## Critical stability follow-up

| Model / platform | Result |
|---|---|
| Qwen3 0.6B on Reno 4Z / Xiaomi 12T Pro | NOT RUN: physical devices and diagnostic logs unavailable |
| Qwen3 1.7B Vietnamese output | NOT RUN: real model weights/inference unavailable; fluency not asserted |
| Qwen3 thinking configuration | PASS (source + request mock): WebLLM v0.2.89 Qwen3 example documents thinking-on by default and the worker now sends the documented disable option |
| Tokenizer/weights integrity at runtime | NOT VERIFIED: IDs/config mapping checked against pinned WebLLM prebuilt catalog; downloaded cache bytes/hash not independently inspected |
| WebGPU model-size allocation and shader compatibility | NOT RUN: the new mock preflight only validates a 256-byte storage buffer and queue submission; it cannot represent model allocation or device-specific shaders |

All model and device rows marked NOT RUN remain unverified. Unit tests and the small-buffer preflight are not real inference and are not reported as model compatibility passes.

## Cross-device repeated-output screenshot investigation

| Evidence/check | Finding |
|---|---|
| Screenshot assistant status | Repetition guard cancelled a stream after repeated punctuation; this confirms generated malformed output, not a GPU failure |
| Screenshot DevTools `runtime.lastError` | Not found in source and no `chrome.runtime` use exists in app code; consistent with a browser extension port error |
| Screenshot release notice text in DOM | App signals a new service-worker release; reload the page so the current tab runs the newest JavaScript |
| Failed-turn context reproduction | PASS: reproduced adjacent user messages when cancelled assistant turns are omitted; builder now retains only valid pairs and the current pending user |
| Initial bad generation on PC/mobile | NOT REPRODUCED: no model inference session or device logs available |

The context fix prevents failed turns from contaminating following prompts. The bounded retry can recover from limited detectable output failures but cannot guarantee factual correctness or explain the first invalid model output. See the investigation sections in `IMPLEMENTATION_REPORT.md`; no GPU/hardware root cause is inferred from this screenshot.
