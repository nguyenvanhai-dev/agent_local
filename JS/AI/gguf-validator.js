const MAX_METADATA_BYTES = 16 * 1024 * 1024;
const MAX_METADATA_ENTRIES = 100_000;
const MAX_ARRAY_ITEMS = 5_000_000;
const VALUE_SIZES = new Map([
  [0, 1], [1, 1], [2, 2], [3, 2], [4, 4], [5, 4],
  [6, 4], [7, 1], [10, 8], [11, 8], [12, 8]
]);

export class GGUFValidationError extends Error {
  constructor(message, code = "GGUF_INVALID") {
    super(message);
    this.name = "GGUFValidationError";
    this.code = code;
  }
}

class GGUFReader {
  constructor(bytes) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.offset = 0;
  }

  require(length) {
    if (!Number.isSafeInteger(length) || length < 0 || this.offset + length > this.bytes.length) {
      throw new GGUFValidationError("GGUF metadata is truncated or exceeds the safe inspection limit.", "GGUF_METADATA_TRUNCATED");
    }
  }

  u32() {
    this.require(4);
    const value = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return value;
  }

  u64() {
    this.require(8);
    const low = this.view.getUint32(this.offset, true);
    const high = this.view.getUint32(this.offset + 4, true);
    this.offset += 8;
    const value = high * 0x1_0000_0000 + low;
    if (!Number.isSafeInteger(value)) {
      throw new GGUFValidationError("GGUF metadata contains an unsafe integer length.", "GGUF_METADATA_INVALID");
    }
    return value;
  }

  string() {
    const length = this.u64();
    if (length > MAX_METADATA_BYTES) {
      throw new GGUFValidationError("GGUF metadata string is larger than the inspection limit.", "GGUF_METADATA_TOO_LARGE");
    }
    this.require(length);
    const value = new TextDecoder("utf-8", { fatal: true }).decode(this.bytes.subarray(this.offset, this.offset + length));
    this.offset += length;
    return value;
  }

  skipString() {
    const length = this.u64();
    if (length > MAX_METADATA_BYTES) {
      throw new GGUFValidationError("GGUF metadata string is larger than the inspection limit.", "GGUF_METADATA_TOO_LARGE");
    }
    this.require(length);
    this.offset += length;
  }

  skipValue(type) {
    if (type === 8) {
      this.string();
      return;
    }
    if (type === 9) {
      const elementType = this.u32();
      const length = this.u64();
      if (length > MAX_ARRAY_ITEMS) {
        throw new GGUFValidationError("GGUF metadata array exceeds the safe inspection limit.", "GGUF_METADATA_TOO_LARGE");
      }
      if (elementType === 8) {
        for (let index = 0; index < length; index += 1) this.skipString();
        return;
      }
      const elementSize = VALUE_SIZES.get(elementType);
      if (!elementSize) throw new GGUFValidationError("GGUF metadata uses an unknown value type.", "GGUF_METADATA_INVALID");
      this.require(elementSize * length);
      this.offset += elementSize * length;
      return;
    }
    const size = VALUE_SIZES.get(type);
    if (!size) throw new GGUFValidationError("GGUF metadata uses an unknown value type.", "GGUF_METADATA_INVALID");
    this.require(size);
    this.offset += size;
  }

  readTextValue(type) {
    if (type === 8) return this.string();
    if (type === 4) return this.u32();
    return null;
  }

  readIntegerValue(type) {
    if (type === 4) return this.u32();
    if (type === 5) {
      this.require(4);
      const value = this.view.getInt32(this.offset, true);
      this.offset += 4;
      return value;
    }
    if (type === 10) return this.u64();
    return null;
  }
}

export async function inspectGGUFFile(file, { requireModelMetadata = true } = {}) {
  if (!(file instanceof Blob) || typeof file.name !== "string" || !file.name.toLowerCase().endsWith(".gguf")) {
    throw new GGUFValidationError("Choose a file with the .gguf extension.", "GGUF_FILE_TYPE");
  }
  if (file.size < 24) throw new GGUFValidationError(`${file.name} is too small to contain a GGUF header.`);
  const header = new Uint8Array(await file.slice(0, Math.min(file.size, MAX_METADATA_BYTES)).arrayBuffer());
  if (String.fromCharCode(...header.subarray(0, 4)) !== "GGUF") {
    throw new GGUFValidationError(`${file.name} does not contain a GGUF header. HTML/error pages are not model files.`);
  }
  const reader = new GGUFReader(header);
  reader.offset = 4;
  const version = reader.u32();
  if (![2, 3].includes(version)) {
    throw new GGUFValidationError(`GGUF version ${version} is not supported by this validator.`, "GGUF_VERSION_UNSUPPORTED");
  }
  const tensorCount = reader.u64();
  const metadataCount = reader.u64();
  if (tensorCount === 0 || (requireModelMetadata && metadataCount === 0) || metadataCount > MAX_METADATA_ENTRIES) {
    throw new GGUFValidationError("GGUF header contains invalid tensor or metadata counts.", "GGUF_HEADER_INVALID");
  }

  let architecture = null;
  let tokenizerTokenCount = null;
  const architectureMetadata = {};
  for (let index = 0; index < metadataCount; index += 1) {
    const key = reader.string();
    const valueType = reader.u32();
    if (key === "general.architecture") {
      architecture = reader.readTextValue(valueType);
      if (architecture === null) reader.skipValue(valueType);
    } else if (/\.(?:block_count|embedding_length|attention\.head_count(?:_kv)?)$/.test(key)) {
      const value = reader.readIntegerValue(valueType);
      if (Number.isSafeInteger(value) && value > 0) {
        architectureMetadata[key.slice(key.indexOf(".") + 1)] = value;
      } else {
        reader.skipValue(valueType);
      }
    } else if (key === "tokenizer.ggml.tokens" && valueType === 9) {
      const elementType = reader.u32();
      tokenizerTokenCount = reader.u64();
      if (tokenizerTokenCount > MAX_ARRAY_ITEMS) {
        throw new GGUFValidationError("Tokenizer vocabulary exceeds the safe inspection limit.", "GGUF_METADATA_TOO_LARGE");
      }
      if (elementType !== 8) {
        throw new GGUFValidationError("Tokenizer vocabulary metadata must be an array of strings.", "GGUF_TOKENIZER_INVALID");
      }
      for (let token = 0; token < tokenizerTokenCount; token += 1) reader.skipString();
    } else {
      reader.skipValue(valueType);
    }
  }

  if (requireModelMetadata && (typeof architecture !== "string" || !architecture.trim())) {
    throw new GGUFValidationError("GGUF is missing general.architecture metadata.", "GGUF_ARCHITECTURE_MISSING");
  }
  if (requireModelMetadata && (!Number.isInteger(tokenizerTokenCount) || tokenizerTokenCount < 1)) {
    throw new GGUFValidationError("GGUF is missing tokenizer.ggml.tokens metadata.", "GGUF_TOKENIZER_MISSING");
  }
  return {
    name: file.name,
    size: file.size,
    version,
    tensorCount,
    metadataCount,
    architecture,
    architectureMetadata,
    tokenizerTokenCount,
    runtimeCompatibility: "unknown-until-runtime-load"
  };
}

export async function validateGGUFFiles(files) {
  if (!files || files.length === 0) throw new GGUFValidationError("Select one GGUF file or a complete shard set.");
  const orderedFiles = [...files].sort((left, right) =>
    left.name.localeCompare(right.name, undefined, { numeric: true })
  );
  const shard = orderedFiles[0].name.match(/^(.*)-(\d{5})-of-(\d{5})\.gguf$/i);
  if (shard) {
    if (Number(shard[2]) !== 1) {
      throw new GGUFValidationError(`The first shard is missing; expected ${shard[1]}-00001-of-${shard[3]}.gguf.`, "GGUF_SHARDS_INCOMPLETE");
    }
    const expected = Number(shard[3]);
    if (orderedFiles.length !== expected) {
      throw new GGUFValidationError(`This model needs ${expected} shards; ${orderedFiles.length} were selected.`, "GGUF_SHARDS_INCOMPLETE");
    }
    for (let index = 0; index < expected; index += 1) {
      const expectedName = `${shard[1]}-${String(index + 1).padStart(5, "0")}-of-${shard[3]}.gguf`;
      if (orderedFiles[index].name !== expectedName) {
        throw new GGUFValidationError(`The shard set is incomplete; ${expectedName} is missing.`, "GGUF_SHARDS_INCOMPLETE");
      }
    }
  } else if (orderedFiles.length > 1) {
    throw new GGUFValidationError("Multiple files must form one complete numbered GGUF shard set.", "GGUF_SHARDS_INVALID");
  }

  const inspected = await Promise.all(orderedFiles.map((file, index) =>
    inspectGGUFFile(file, { requireModelMetadata: index === 0 })
  ));
  const architectures = new Set(inspected.map((entry) => entry.architecture).filter(Boolean));
  const versions = new Set(inspected.map((entry) => entry.version));
  if (architectures.size === 0) {
    throw new GGUFValidationError("The first GGUF shard does not contain model architecture metadata.", "GGUF_ARCHITECTURE_MISSING");
  }
  if (versions.size !== 1) throw new GGUFValidationError("GGUF shards use different format versions.", "GGUF_SHARDS_INVALID");
  if (architectures.size !== 1) throw new GGUFValidationError("GGUF shards disagree about their architecture.", "GGUF_SHARDS_INVALID");
  return {
    valid: true,
    files: inspected,
    architecture: inspected[0].architecture,
    architectureMetadata: inspected[0].architectureMetadata,
    totalBytes: inspected.reduce((total, file) => total + file.size, 0),
    shardCount: inspected.length,
    runtimeCompatibility: "unknown-until-runtime-load"
  };
}
