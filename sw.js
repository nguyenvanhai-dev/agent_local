const CACHE_NAME = "vwuai-shell-v19";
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
  "./JS/AI/webgpu-compatibility.js",
  "./JS/AI/resource-estimator.js",
  "./JS/AI/model-catalog.js",
  "./JS/AI/runtime-mode.js",
  "./JS/AI/gguf-validator.js",
  "./JS/AI/gguf-downloader.js",
  "./JS/AI/model-storage.js",
  "./JS/AI/sha256.js",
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
      cache.addAll(APP_FILES.map((path) =>
        new Request(new URL(path, self.registration.scope), { cache: "reload" })
      ))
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
    (async () => {
      const cacheName = isShellAsset ? CACHE_NAME : EXTERNAL_RUNTIME_CACHE;
      const cache = await caches.open(cacheName);
      const cached = await cache.match(event.request);
      if (cached) return cached;

      try {
        const request = new Request(event.request, { cache: "no-cache" });
        const response = await fetch(request);
        if (response.ok) await cache.put(event.request, response.clone());
        return response;
      } catch {
        if (event.request.mode === "navigate") {
          const fallback = await cache.match(new URL("./index.html", self.registration.scope).href);
          if (fallback) return fallback;
        }
        return Response.error();
      }
    })()
  );
});
