# VWU AI Local Platform Upgrade — Test Report

Date: 2026-12-17

## Automated regression checks

| Test | Result | Coverage |
|---|---|---|
| `tests/local-ai-regressions.test.mjs` | PASS | Existing chat, language, search, repetition, Adreno warning, and worker request behavior |
| `tests/p1-p2-core.test.mjs` | PASS | Bounded conversation context, sampling, resource-plan warnings and confirmation gate |
| `tests/p3-memory.test.mjs` | PASS | Existing IndexedDB memory behavior |
| `tests/p4-p10-core.test.mjs` | PASS | Existing language, storage, knowledge, and export behavior |
| `tests/runtime-model-center.test.mjs` | PASS | Runtime choice, retry cap, GPU error classification, SHA-256 vectors, GGUF v3 metadata/header checks, incomplete shards, resource estimates, device profiler output, HTTPS/private-host rejection, fake OPFS streaming, Range resume, CORS/network error propagation |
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
