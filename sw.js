const CACHE_NAME = "vwuai-shell-v6";
const EXTERNAL_RUNTIME_CACHE = "vwuai-runtime-v1";
const APP_FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./Assets/icons/vwuai.svg",
  "./CSS/main.css",
  "./CSS/layout.css",
  "./CSS/chat.css",
  "./CSS/components.css",
  "./CSS/responsive.css",
  "./JS/app.js",
  "./JS/config.js",
  "./JS/router.js",
  "./JS/events.js",
  "./JS/AI/device-capability.js",
  "./JS/AI/generation-config.js",
  "./JS/AI/gpu-error-classifier.js",
  "./JS/AI/resource-estimator.js",
  "./JS/AI/model-catalog.js",
  "./JS/AI/runtime.js",
  "./JS/AI/inference-worker.js",
  "./JS/AI/gguf-runtime.js",
  "./JS/AI/gguf-inference-worker.js",
  "./JS/Storage/local-database.js",
  "./JS/Memory/memory-schema.js",
  "./JS/Memory/memory-store.js",
  "./JS/Memory/memory-summary.js",
  "./JS/Memory/memory-retriever.js",
  "./JS/Memory/memory-manager.js",
  "./JS/Language/core/language-detector.js",
  "./JS/Language/core/language-normalizer.js",
  "./JS/Language/core/language-validator.js",
  "./JS/Language/core/language-engine.js",
  "./JS/Language/dictionaries/vietkey.js",
  "./JS/Language/dictionaries/russian.js",
  "./JS/Language/dictionaries/english-us.js",
  "./JS/Language/dictionaries/chinese.js",
  "./JS/Language/config/language-config.js",
  "./JS/Language/translate.js",
  "./JS/Search/web-search.js",
  "./JS/Knowledge/chunker.js",
  "./JS/Knowledge/local-embeddings.js",
  "./JS/Knowledge/knowledge-manager.js",
  "./JS/FineTuning/dataset-builder.js",
  "./JS/Chat/chat-controller.js",
  "./JS/Chat/conversation-manager.js",
  "./JS/Chat/message-renderer.js",
  "./JS/Chat/streaming.js",
  "./JS/Chat/generation-gate.js",
  "./JS/Chat/repetition-guard.js",
  "./Data/app-config.json",
  "./Data/model-catalog.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(APP_FILES.map((path) => new URL(path, self.registration.scope).href))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((cacheName) => cacheName.startsWith("vwuai-shell-") && cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  const isShellAsset = requestUrl.origin === self.location.origin;
  const isRuntimeAsset = requestUrl.hostname === "esm.run"
    || (requestUrl.hostname === "cdn.jsdelivr.net" && /\.(?:js|mjs|wasm)$/.test(requestUrl.pathname));
  if (!isShellAsset && !isRuntimeAsset) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          const cacheName = isShellAsset ? CACHE_NAME : EXTERNAL_RUNTIME_CACHE;
          caches.open(cacheName).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (event.request.mode === "navigate") {
          return caches.match(new URL("./index.html", self.registration.scope).href);
        }
        return Response.error();
      })
  );
});
