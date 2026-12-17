const DATABASE_NAME = "vwuai-models";
const DATABASE_VERSION = 1;
const MODEL_STORE = "models";
const MODEL_DIRECTORY = "vwuai-models";
let modelSequence = 0;

function createModelId() {
  return globalThis.crypto?.randomUUID?.() ?? `model-${Date.now()}-${modelSequence++}`;
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result), { once: true });
    request.addEventListener("error", () => reject(request.error || new Error("Model metadata storage failed.")), { once: true });
  });
}

export class ModelStorage {
  constructor({ storage = globalThis.navigator?.storage, indexedDB = globalThis.indexedDB } = {}) {
    this.storage = storage;
    this.indexedDB = indexedDB;
    this.databasePromise = null;
  }

  async openDatabase() {
    if (!this.indexedDB) throw new Error("IndexedDB is unavailable; installed model metadata cannot be saved.");
    if (!this.databasePromise) {
      this.databasePromise = new Promise((resolve, reject) => {
        const request = this.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
        request.addEventListener("upgradeneeded", () => {
          if (!request.result.objectStoreNames.contains(MODEL_STORE)) {
            request.result.createObjectStore(MODEL_STORE, { keyPath: "id" });
          }
        });
        request.addEventListener("success", () => resolve(request.result), { once: true });
        request.addEventListener("error", () => reject(request.error || new Error("Could not open model metadata storage.")), { once: true });
        request.addEventListener("blocked", () => reject(new Error("Model metadata storage is blocked by another tab.")), { once: true });
      }).catch((error) => {
        this.databasePromise = null;
        throw error;
      });
    }
    return this.databasePromise;
  }

  async rootDirectory() {
    if (typeof this.storage?.getDirectory !== "function") {
      throw new Error("OPFS is unavailable. Large GGUF files cannot be safely persisted on this browser.");
    }
    return this.storage.getDirectory();
  }

  async saveFiles(files, { id = createModelId(), source = "device-upload", validation = null } = {}) {
    if (!Array.isArray(files) || files.length === 0) throw new TypeError("At least one model file is required.");
    if (!/^[A-Za-z0-9-]{1,80}$/.test(id)) throw new TypeError("Model ID must be a safe local identifier.");
    const db = await this.openDatabase();
    const existing = await requestToPromise(db.transaction(MODEL_STORE, "readonly").objectStore(MODEL_STORE).get(id));
    if (existing) throw new Error("A model with this local ID is already installed.");
    const directory = await this.rootDirectory();
    const modelsDirectory = await directory.getDirectoryHandle(MODEL_DIRECTORY, { create: true });
    const modelDirectory = await modelsDirectory.getDirectoryHandle(id, { create: true });
    const names = new Set();
    let totalBytes = 0;
    try {
      for (const file of files) {
        if (!(file instanceof Blob) || !/^[A-Za-z0-9._-]{1,160}\.gguf$/i.test(file.name)) {
          throw new TypeError("Only safely named .gguf files can be installed.");
        }
        if (names.has(file.name)) throw new Error(`Duplicate GGUF shard name: ${file.name}`);
        names.add(file.name);
        const handle = await modelDirectory.getFileHandle(file.name, { create: true });
        const writable = await handle.createWritable();
        await file.stream().pipeTo(writable);
        totalBytes += file.size;
      }
      const record = {
        id,
        names: [...names],
        sizeBytes: totalBytes,
        source: String(source).slice(0, 2048),
        modelRevision: String(source).match(/\/resolve\/([a-f\d]{7,64})(?:\/|$)/i)?.[1] ?? null,
        formatVersion: validation?.files?.[0]?.version ?? null,
        createdAt: new Date().toISOString(),
        validation,
        active: false
      };
      const transaction = db.transaction(MODEL_STORE, "readwrite");
      transaction.objectStore(MODEL_STORE).put(record);
      await new Promise((resolve, reject) => {
        transaction.addEventListener("complete", resolve, { once: true });
        transaction.addEventListener("error", () => reject(transaction.error || new Error("Could not save model metadata.")), { once: true });
        transaction.addEventListener("abort", () => reject(transaction.error || new Error("Model metadata save was aborted.")), { once: true });
      });
      return record;
    } catch (error) {
      await modelsDirectory.removeEntry(id, { recursive: true }).catch(() => {});
      throw error;
    }
  }

  async list() {
    const db = await this.openDatabase();
    return requestToPromise(db.transaction(MODEL_STORE, "readonly").objectStore(MODEL_STORE).getAll());
  }

  async getFiles(id) {
    const db = await this.openDatabase();
    const record = await requestToPromise(db.transaction(MODEL_STORE, "readonly").objectStore(MODEL_STORE).get(id));
    if (!record) throw new Error("The selected GGUF model is not installed.");
    const root = await this.rootDirectory();
    const modelDirectory = await (await root.getDirectoryHandle(MODEL_DIRECTORY)).getDirectoryHandle(id);
    return Promise.all(record.names.map(async (name) => modelDirectory.getFileHandle(name).then((handle) => handle.getFile())));
  }

  async setActive(id) {
    const db = await this.openDatabase();
    const transaction = db.transaction(MODEL_STORE, "readwrite");
    const store = transaction.objectStore(MODEL_STORE);
    const cursorRequest = store.openCursor();
    cursorRequest.addEventListener("success", () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      cursor.update({ ...cursor.value, active: cursor.value.id === id });
      cursor.continue();
    });
    await new Promise((resolve, reject) => {
      transaction.addEventListener("complete", resolve, { once: true });
      transaction.addEventListener("error", () => reject(transaction.error || new Error("Could not update active model.")), { once: true });
      transaction.addEventListener("abort", () => reject(transaction.error || new Error("Active model update was aborted.")), { once: true });
    });
  }

  async remove(id) {
    const db = await this.openDatabase();
    const record = await requestToPromise(db.transaction(MODEL_STORE, "readonly").objectStore(MODEL_STORE).get(id));
    if (!record) return false;
    if (record.active) throw new Error("Deactivate or unload this model before deleting it.");
    const root = await this.rootDirectory();
    const modelsDirectory = await root.getDirectoryHandle(MODEL_DIRECTORY);
    await modelsDirectory.removeEntry(id, { recursive: true });
    const transaction = db.transaction(MODEL_STORE, "readwrite");
    transaction.objectStore(MODEL_STORE).delete(id);
    await new Promise((resolve, reject) => {
      transaction.addEventListener("complete", resolve, { once: true });
      transaction.addEventListener("error", () => reject(transaction.error || new Error("Could not remove model metadata.")), { once: true });
      transaction.addEventListener("abort", () => reject(transaction.error || new Error("Model removal was aborted.")), { once: true });
    });
    return true;
  }
}
