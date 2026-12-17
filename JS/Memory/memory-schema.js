export const MEMORY_KINDS = Object.freeze(["confirmed", "uncertain", "summary"]);

export function createMemoryId() {
  return globalThis.crypto?.randomUUID?.() ?? `memory-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function normalizeMemory(record) {
  if (!record || typeof record.text !== "string") throw new TypeError("Memory text is required.");
  if (!MEMORY_KINDS.includes(record.kind)) throw new TypeError("Unsupported memory kind.");
  return {
    id: typeof record.id === "string" && record.id ? record.id : createMemoryId(),
    kind: record.kind,
    text: record.text.trim().slice(0, 2000),
    sourceConversationId: typeof record.sourceConversationId === "string" ? record.sourceConversationId : null,
    createdAt: typeof record.createdAt === "string" ? record.createdAt : new Date().toISOString(),
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : new Date().toISOString()
  };
}
