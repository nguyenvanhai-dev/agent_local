import { SHA256 } from "./sha256.js";
import { validateGGUFFiles } from "./gguf-validator.js";

const DOWNLOAD_DIRECTORY = "vwuai-model-downloads";
const DEFAULT_MAX_DOWNLOAD_BYTES = 32 * 1024 ** 3;

function assertSafeHttpsUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new TypeError("Enter a valid direct HTTPS URL to a GGUF file.");
  }
  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  const octets = hostname.split(".").map(Number);
  const isIPv4 = octets.length === 4 && octets.every((part) => Number.isInteger(part) && part >= 0 && part <= 255);
  const privateIPv4 = isIPv4 && (
    octets[0] === 0 || octets[0] === 10 || octets[0] === 127 || octets[0] >= 224
    || (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127)
    || (octets[0] === 169 && octets[1] === 254)
    || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
    || (octets[0] === 192 && (octets[1] === 168 || octets[1] === 0))
    || (octets[0] === 198 && (octets[1] === 18 || octets[1] === 19 || octets[1] === 51))
    || (octets[0] === 203 && octets[1] === 0 && octets[2] === 113)
  );
  const ipv6Literal = hostname.startsWith("[") && hostname.endsWith("]");
  if (
    url.protocol !== "https:"
    || url.username
    || url.password
    || privateIPv4
    || ipv6Literal
    || hostname === "localhost"
    || hostname.endsWith(".localhost")
    || hostname.endsWith(".local")
    || hostname.endsWith(".internal")
    || (!isIPv4 && !hostname.includes("."))
  ) {
    throw new TypeError("Only public HTTPS model URLs are allowed; credentials and local/private hosts are rejected.");
  }
  return url;
}

function getDownloadId(url) {
  let hash = 2166136261;
  for (const character of url) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `download-${(hash >>> 0).toString(16)}`;
}

async function getDownloadFile(storage, id, name) {
  const root = await storage.getDirectory();
  const directory = await root.getDirectoryHandle(DOWNLOAD_DIRECTORY, { create: true });
  return directory.getFileHandle(`${id}-${name}`, { create: true });
}

function safeFileName(value) {
  let name = String(value || "").split(/[?#]/, 1)[0].split("/").pop() || "model.gguf";
  try {
    name = decodeURIComponent(name);
  } catch {
    throw new TypeError("The download URL contains an invalid encoded filename.");
  }
  if (!/^[A-Za-z0-9._-]{1,160}\.gguf$/i.test(name)) {
    throw new TypeError("The download URL must end in a safe .gguf filename.");
  }
  return name;
}

function parseTotal(response, offset) {
  const range = response.headers.get("content-range")?.match(/\/(\d+)$/);
  if (range) return Number(range[1]);
  const length = Number(response.headers.get("content-length"));
  return Number.isFinite(length) && length >= 0 ? length + offset : null;
}

function assertModelResponse(response) {
  if (!response.ok) throw new Error(`GGUF download failed with HTTP ${response.status}.`);
  const contentType = response.headers.get("content-type")?.toLowerCase() || "";
  if (contentType.includes("text/html") || contentType.includes("application/json")) {
    throw new Error("The server returned a web page or JSON instead of a GGUF model.");
  }
  if (response.url) assertSafeHttpsUrl(response.url);
  if (!response.body) throw new Error("The server did not provide a streaming response body.");
}

async function hashExistingFile(file, digest, onProgress) {
  const reader = file.stream().getReader();
  let loaded = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      digest.update(value);
      loaded += value.length;
      onProgress?.({ loaded, total: file.size, hashingExisting: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function downloadGGUF(urlInput, {
  storage = globalThis.navigator?.storage,
  signal,
  expectedBytes = null,
  maxBytes = DEFAULT_MAX_DOWNLOAD_BYTES,
  sha256 = null,
  onProgress = () => {},
  fetchImpl = globalThis.fetch
} = {}) {
  const url = assertSafeHttpsUrl(urlInput);
  if (typeof storage?.getDirectory !== "function") {
    throw new Error("OPFS is unavailable; direct large-model downloads are disabled to avoid buffering the full model in RAM.");
  }
  if (typeof fetchImpl !== "function") throw new Error("Fetch is unavailable in this browser.");
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new TypeError("Maximum download size must be a positive safe integer.");
  const expectedDigest = sha256 === null ? null : String(sha256).toLowerCase();
  if (expectedDigest && !/^[a-f\d]{64}$/.test(expectedDigest)) {
    throw new TypeError("SHA-256 checksum must contain exactly 64 hexadecimal characters.");
  }
  const name = safeFileName(url.pathname);
  if (Number.isFinite(expectedBytes) && expectedBytes > maxBytes) {
    throw new Error(`The GGUF exceeds the ${formatByteLimit(maxBytes)} direct-download safety limit.`);
  }
  const id = getDownloadId(url.href);
  const handle = await getDownloadFile(storage, id, name);
  const existing = await handle.getFile();
  let offset = existing.size;
  if (offset > maxBytes) throw new Error(`The partial GGUF exceeds the ${formatByteLimit(maxBytes)} direct-download safety limit.`);
  const digest = new SHA256();

  if (offset > 0) {
    const header = new Uint8Array(await existing.slice(0, 4).arrayBuffer());
    if (String.fromCharCode(...header) !== "GGUF") {
      await handle.createWritable().then((writer) => writer.close());
      offset = 0;
    } else {
      await hashExistingFile(existing, digest, onProgress);
    }
  }

  const response = await fetchImpl(url.href, {
    headers: { Range: `bytes=${offset}-` },
    signal,
    credentials: "omit",
    redirect: "follow"
  });
  assertModelResponse(response);
  if (offset > 0 && response.status !== 206) {
    throw new Error("The server does not support byte-range resume for this interrupted download.");
  }
  if (response.status === 206) {
    const rangeStart = response.headers.get("content-range")?.match(/^bytes\s+(\d+)-/i);
    if (!rangeStart || Number(rangeStart[1]) !== offset) {
      throw new Error("The server returned an invalid HTTP Range response; download was not appended.");
    }
  }
  const total = parseTotal(response, offset);
  if (total === null && !(Number.isFinite(expectedBytes) && expectedBytes > 0)) {
    throw new Error("The server did not expose a total file size. Download was stopped because completeness cannot be verified.");
  }
  if (total !== null && total > maxBytes) {
    throw new Error(`The GGUF exceeds the ${formatByteLimit(maxBytes)} direct-download safety limit.`);
  }
  if (Number.isFinite(expectedBytes) && expectedBytes > 0 && total !== null && total !== expectedBytes) {
    throw new Error(`The server size (${total} bytes) does not match the expected size (${expectedBytes} bytes).`);
  }
  const expectedTotal = total ?? (Number.isFinite(expectedBytes) && expectedBytes > 0 ? expectedBytes : null);

  const writable = await handle.createWritable({ keepExistingData: offset > 0 });
  if (offset > 0) await writable.seek(offset);
  const reader = response.body.getReader();
  let loaded = offset;
  let prefix = new Uint8Array(0);
  const startedAt = performance.now();
  let firstChunk = true;
  try {
    while (true) {
      if (signal?.aborted) throw new DOMException("Download cancelled.", "AbortError");
      const { done, value } = await reader.read();
      if (done) break;
      let chunk = value;
      if (firstChunk && offset === 0) {
        const combined = new Uint8Array(prefix.length + chunk.length);
        combined.set(prefix);
        combined.set(chunk, prefix.length);
        prefix = combined;
        if (prefix.length < 4) continue;
        const signature = String.fromCharCode(...prefix.subarray(0, 4));
        if (signature !== "GGUF") {
          throw new Error("The URL did not return a GGUF file (response was not a GGUF header).");
        }
        chunk = prefix;
        firstChunk = false;
        prefix = new Uint8Array(0);
      }
      if (loaded + chunk.length > maxBytes) {
        throw new Error(`The GGUF exceeded the ${formatByteLimit(maxBytes)} direct-download safety limit.`);
      }
      await writable.write(chunk);
      digest.update(chunk);
      loaded += chunk.length;
      const elapsedSeconds = Math.max(0.001, (performance.now() - startedAt) / 1000);
      onProgress({
        loaded,
        total: expectedTotal,
        bytesPerSecond: Math.max(0, (loaded - offset) / elapsedSeconds),
        resumable: response.status === 206
      });
    }
    if (firstChunk && offset === 0) throw new Error("The server response was empty or too short to contain a GGUF header.");
    if (expectedTotal !== null && loaded !== expectedTotal) {
      await writable.close();
      throw new Error(`Download ended at ${loaded} of ${expectedTotal} bytes. Retry to resume if the server supports HTTP Range.`);
    }
    await writable.close();
  } catch (error) {
    await reader.cancel(error).catch(() => {});
    await writable.close().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }

  const downloadedFile = await handle.getFile();
  let validation;
  try {
    validation = await validateGGUFFiles([downloadedFile]);
  } catch (error) {
    const root = await storage.getDirectory();
    const directory = await root.getDirectoryHandle(DOWNLOAD_DIRECTORY);
    await directory.removeEntry(`${id}-${name}`).catch(() => {});
    throw error;
  }
  const actualDigest = digest.digest();
  if (expectedDigest && actualDigest !== expectedDigest) {
    const root = await storage.getDirectory();
    const directory = await root.getDirectoryHandle(DOWNLOAD_DIRECTORY);
    await directory.removeEntry(`${id}-${name}`);
    throw new Error("Downloaded model SHA-256 does not match the supplied checksum.");
  }
  return {
    file: new File([downloadedFile], name, { type: "application/octet-stream" }),
    name,
    bytes: downloadedFile.size,
    sha256: actualDigest,
    validation,
    source: `${url.origin}${url.pathname}`,
    downloadUrl: url.href,
    resumable: response.status === 206
  };
}

function formatByteLimit(bytes) {
  return `${(bytes / 1024 ** 3).toFixed(0)} GiB`;
}

export async function removeStagedGGUF(storage, sourceUrl) {
  const url = assertSafeHttpsUrl(sourceUrl);
  const name = safeFileName(url.pathname);
  const id = getDownloadId(url.href);
  const root = await storage.getDirectory();
  const directory = await root.getDirectoryHandle(DOWNLOAD_DIRECTORY);
  await directory.removeEntry(`${id}-${name}`);
}
