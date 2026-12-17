import assert from "node:assert/strict";
import { canAttemptWebGPULoad, chooseRuntime, normalizeRuntimeMode } from "../JS/AI/runtime-mode.js";
import { classifyGpuFailure } from "../JS/AI/gpu-error-classifier.js";
import { validateGGUFFiles } from "../JS/AI/gguf-validator.js";
import { SHA256 } from "../JS/AI/sha256.js";
import { downloadGGUF } from "../JS/AI/gguf-downloader.js";
import { detectDeviceCapabilities } from "../JS/AI/device-capability.js";
import { estimateGGUFMemory } from "../JS/AI/resource-estimator.js";
import { LocalAIRuntime } from "../JS/AI/runtime.js";
import { ModelCatalog } from "../JS/AI/model-catalog.js";

function u32(value) {
  const buffer = new ArrayBuffer(4);
  new DataView(buffer).setUint32(0, value, true);
  return new Uint8Array(buffer);
}

function u64(value) {
  const buffer = new ArrayBuffer(8);
  new DataView(buffer).setBigUint64(0, BigInt(value), true);
  return new Uint8Array(buffer);
}

function ggufString(value) {
  const encoded = new TextEncoder().encode(value);
  return new Uint8Array([...u64(encoded.length), ...encoded]);
}

function ggufFixture() {
  return new Uint8Array([
    ...new TextEncoder().encode("GGUF"),
    ...u32(3),
    ...u64(1),
    ...u64(6),
    ...ggufString("general.architecture"),
    ...u32(8),
    ...ggufString("llama"),
    ...ggufString("llama.block_count"),
    ...u32(4),
    ...u32(24),
    ...ggufString("llama.embedding_length"),
    ...u32(4),
    ...u32(2048),
    ...ggufString("llama.attention.head_count"),
    ...u32(4),
    ...u32(16),
    ...ggufString("llama.attention.head_count_kv"),
    ...u32(4),
    ...u32(4),
    ...ggufString("tokenizer.ggml.tokens"),
    ...u32(9),
    ...u32(8),
    ...u64(1),
    ...ggufString("hello"),
    ...new Uint8Array(8)
  ]);
}

class MockFileHandle {
  constructor(name) {
    this.name = name;
    this.file = new File([], name);
  }

  async getFile() {
    return this.file;
  }

  async createWritable({ keepExistingData = false } = {}) {
    const handle = this;
    let bytes = keepExistingData ? new Uint8Array(await this.file.arrayBuffer()) : new Uint8Array();
    let position = 0;
    return {
      async seek(offset) { position = offset; },
      async write(chunk) {
        const source = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
        const end = position + source.length;
        const next = new Uint8Array(Math.max(bytes.length, end));
        next.set(bytes);
        next.set(source, position);
        bytes = next;
        position = end;
      },
      async close() { handle.file = new File([bytes], handle.name); }
    };
  }
}

class MockDirectory {
  constructor() {
    this.files = new Map();
    this.directories = new Map();
  }

  async getDirectoryHandle(name) {
    if (!this.directories.has(name)) this.directories.set(name, new MockDirectory());
    return this.directories.get(name);
  }

  async getFileHandle(name) {
    if (!this.files.has(name)) this.files.set(name, new MockFileHandle(name));
    return this.files.get(name);
  }

  async removeEntry(name) {
    if (!this.files.delete(name) && !this.directories.delete(name)) throw new Error("Entry not found.");
  }
}

assert.equal(normalizeRuntimeMode("unexpected"), "auto");
assert.deepEqual(chooseRuntime("auto", { webGPUAvailable: true, ggufModelAvailable: true }).runtime, "webllm");
assert.deepEqual(chooseRuntime("auto", { webGPUAvailable: false, ggufModelAvailable: true }).runtime, "gguf");
assert.equal(chooseRuntime("cpu", { webGPUAvailable: true, ggufModelAvailable: false }).runtime, null);
assert.equal(chooseRuntime("gpu", { webGPUAvailable: false }).runtime, null);
assert.equal(canAttemptWebGPULoad(0), true);
assert.equal(canAttemptWebGPULoad(1), true);
assert.equal(canAttemptWebGPULoad(2), false);

const OriginalWorker = globalThis.Worker;
class FailedGPUWorker {
  listeners = new Map();
  addEventListener(type, listener) { this.listeners.set(type, listener); }
  terminate() {}
  postMessage(message) {
    queueMicrotask(() => {
      if (message.type === "INITIALIZE") {
        this.listeners.get("message")?.({ data: {
          type: "STATUS", requestId: message.requestId, status: "runtime-ready", complete: true
        } });
      } else if (message.type === "LOAD_MODEL") {
        this.listeners.get("message")?.({ data: {
          type: "ERROR", requestId: message.requestId, operation: "LOAD_MODEL",
          code: "GPU_DEVICE_LOST", message: "simulated GPU loss"
        } });
      }
    });
  }
}
globalThis.Worker = FailedGPUWorker;
try {
  const runtime = new LocalAIRuntime();
  await assert.rejects(runtime.loadModel("model-one"), /simulated GPU loss/);
  await assert.rejects(runtime.loadModel("model-two"), /simulated GPU loss/);
  await assert.rejects(runtime.loadModel("model-three"), (error) => error.code === "GPU_RETRY_LIMIT");
  assert.equal(runtime.consecutiveGpuFailures, 2);
} finally {
  globalThis.Worker = OriginalWorker;
}

assert.equal(classifyGpuFailure(new Error("GPUBuffer mapAsync failed after device lost")), "GPU_DEVICE_LOST");
const validationError = new Error("WebGPU validation error");
validationError.name = "GPUValidationError";
assert.equal(classifyGpuFailure(validationError), "GPU_VALIDATION_ERROR");
assert.equal(classifyGpuFailure(new Error("out of memory allocating GPU buffer")), "INSUFFICIENT_GPU_RESOURCES");

assert.equal(new SHA256().update(new TextEncoder().encode("abc")).digest(),
  "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
assert.equal(new SHA256().digest(),
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");

const validFile = new File([ggufFixture()], "tiny-Q4_K_M.gguf");
const report = await validateGGUFFiles([validFile]);
assert.equal(report.valid, true);
assert.equal(report.architecture, "llama");
assert.equal(report.architectureMetadata.block_count, 24);
assert.equal(report.runtimeCompatibility, "unknown-until-runtime-load");
await assert.rejects(() => validateGGUFFiles([new File(["<!doctype html>"], "error.gguf")]), /GGUF header/);
const emptyShardMetadata = new Uint8Array([
  ...new TextEncoder().encode("GGUF"), ...u32(3), ...u64(1), ...u64(0)
]);
await assert.rejects(() => validateGGUFFiles([
  new File([ggufFixture()], "split-00001-of-00002.gguf")
]), (error) => error.code === "GGUF_SHARDS_INCOMPLETE");
await assert.rejects(() => validateGGUFFiles([
  new File([emptyShardMetadata], "split-00002-of-00002.gguf")
]), (error) => error.code === "GGUF_SHARDS_INCOMPLETE");
const completeShards = await validateGGUFFiles([
  new File([ggufFixture()], "split-00001-of-00002.gguf"),
  new File([emptyShardMetadata], "split-00002-of-00002.gguf")
]);
assert.equal(completeShards.shardCount, 2);
assert.equal(completeShards.architecture, "llama");
await assert.rejects(() => validateGGUFFiles([
  new File([ggufFixture()], "wrong.txt")
]), (error) => error.code === "GGUF_FILE_TYPE");

const invalidNavigator = {
  hardwareConcurrency: 8,
  deviceMemory: 4,
  storage: { estimate: async () => ({ usage: 10, quota: 100 }) }
};
const capabilities = await detectDeviceCapabilities({
  navigatorObject: invalidNavigator,
  secureContext: true,
  workerSupported: true,
  indexedDBSupported: true
});
assert.equal(capabilities.deviceProfile.logicalCores, 8);
assert.equal(capabilities.deviceProfile.reportedDeviceMemoryGb, 4);
assert.equal(capabilities.deviceProfile.memoryEstimateIsApproximate, true);
assert.equal(typeof capabilities.deviceProfile.wasmSimd, "boolean");
const ggufEstimate = estimateGGUFMemory({
  totalBytes: 1_000_000_000,
  architectureMetadata: {
    block_count: 24,
    embedding_length: 2048,
    attention: { head_count: 16, head_count_kv: 4 }
  }
}, 2048);
assert.equal(ggufEstimate.kvCacheBytes, 2048 * 24 * 4 * 128 * 4);
assert.equal(ggufEstimate.estimatedMinimumBytes, 1_000_000_000 + ggufEstimate.kvCacheBytes);

const fileBytes = ggufFixture();
const storageRoot = new MockDirectory();
const storage = { getDirectory: async () => storageRoot };
const digest = new SHA256().update(fileBytes).digest();
const response = {
  ok: true,
  status: 206,
  url: "https://models.example/tiny.gguf",
  headers: new Headers({
    "content-type": "application/octet-stream",
    "content-range": `bytes 0-${fileBytes.length - 1}/${fileBytes.length}`,
    "content-length": String(fileBytes.length)
  }),
  body: new ReadableStream({ start(controller) { controller.enqueue(fileBytes); controller.close(); } })
};
let receivedRequest;
const download = await downloadGGUF("https://models.example/tiny.gguf", {
  storage,
  sha256: digest,
  fetchImpl: async (url, options) => {
    receivedRequest = { url, options };
    return response;
  }
});
assert.equal(receivedRequest.options.headers.Range, "bytes=0-");
assert.equal(download.sha256, digest);
assert.equal(download.validation.architecture, "llama");
assert.equal(download.file.name, "tiny.gguf");

const originalFetch = globalThis.fetch;
let catalogRequestUrl;
globalThis.fetch = async (url) => {
  catalogRequestUrl = String(url);
  return {
    ok: true,
    status: 200,
    json: async () => ({
      sha: "0123456789abcdef0123456789abcdef01234567",
      siblings: [
        { rfilename: "model-Q4_K_M.gguf", size: 12345 },
        { rfilename: "README.md", size: 15 },
        { rfilename: "mmproj-model.gguf", size: 345 }
      ]
    })
  };
};
try {
  const repository = await new ModelCatalog().findHuggingFaceGGUFRepository("owner/model");
  assert.match(catalogRequestUrl, /\?blobs=true$/);
  assert.equal(repository.revision, "0123456789abcdef0123456789abcdef01234567");
  assert.deepEqual(repository.files, [{ name: "model-Q4_K_M.gguf", sizeBytes: 12345 }]);
} finally {
  globalThis.fetch = originalFetch;
}

const resumeRoot = new MockDirectory();
const resumeStorage = { getDirectory: async () => resumeRoot };
const resumeHeaders = (start, end, total) => new Headers({
  "content-type": "application/octet-stream",
  "content-range": `bytes ${start}-${end}/${total}`,
  "content-length": String(end - start + 1)
});
await assert.rejects(() => downloadGGUF("https://models.example/resume.gguf", {
  storage: resumeStorage,
  fetchImpl: async () => ({
    ok: true,
    status: 206,
    url: "https://models.example/resume.gguf",
    headers: resumeHeaders(0, 7, fileBytes.length),
    body: new ReadableStream({ start(controller) { controller.enqueue(fileBytes.slice(0, 8)); controller.close(); } })
  })
}), /Retry to resume/);
let resumeRange;
const resumed = await downloadGGUF("https://models.example/resume.gguf", {
  storage: resumeStorage,
  sha256: digest,
  fetchImpl: async (_url, options) => {
    resumeRange = options.headers.Range;
    return {
      ok: true,
      status: 206,
      url: "https://models.example/resume.gguf",
      headers: resumeHeaders(8, fileBytes.length - 1, fileBytes.length),
      body: new ReadableStream({ start(controller) { controller.enqueue(fileBytes.slice(8)); controller.close(); } })
    };
  }
});
assert.equal(resumeRange, "bytes=8-");
assert.equal(resumed.sha256, digest);

await assert.rejects(() => downloadGGUF("http://models.example/tiny.gguf", { storage }), /public HTTPS/);
await assert.rejects(() => downloadGGUF("https://127.0.0.1/tiny.gguf", { storage }), /public HTTPS/);
await assert.rejects(() => downloadGGUF("https://models.example/error.gguf", {
  storage,
  fetchImpl: async () => ({
    ok: true,
    status: 200,
    url: "https://models.example/error.gguf",
    headers: new Headers({ "content-type": "text/html" }),
    body: new ReadableStream()
  })
}), /web page or JSON/);
const checksumRoot = new MockDirectory();
await assert.rejects(() => downloadGGUF("https://models.example/bad-checksum.gguf", {
  storage: { getDirectory: async () => checksumRoot },
  sha256: "0".repeat(64),
  fetchImpl: async (url) => ({
    ...response,
    url,
    body: new ReadableStream({ start(controller) { controller.enqueue(fileBytes); controller.close(); } })
  })
}), /SHA-256 does not match/);
await assert.rejects(() => downloadGGUF("https://models.example/tiny.gguf", {
  storage,
  fetchImpl: async () => { throw new TypeError("Failed to fetch"); }
}), /Failed to fetch/);

console.log("Runtime and model-center regression tests passed.");
