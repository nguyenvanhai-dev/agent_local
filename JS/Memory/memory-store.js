export class MemoryStore {
  constructor(database) {
    if (!database) throw new TypeError("A LocalDatabase instance is required.");
    this.database = database;
  }

  put(memory) {
    return this.database.putMemory(memory);
  }

  list() {
    return this.database.getMemories();
  }

  delete(id) {
    return this.database.deleteMemory(id);
  }

  clear() {
    return this.database.clearMemories();
  }
}
