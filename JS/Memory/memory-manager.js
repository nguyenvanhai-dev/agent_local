import { normalizeMemory } from "./memory-schema.js";
import { MemoryStore } from "./memory-store.js";
import { retrieveRelevantMemories } from "./memory-retriever.js";
import { summarizeMessages } from "./memory-summary.js";

export class MemoryManager {
  constructor(database) {
    this.store = new MemoryStore(database);
    this.enabled = true;
  }

  setEnabled(enabled) {
    this.enabled = enabled === true;
  }

  async list() {
    return this.store.list();
  }

  async addConfirmed(text, sourceConversationId = null) {
    if (!this.enabled || typeof text !== "string" || !text.trim()) return null;
    const normalized = normalizeMemory({
      kind: "confirmed",
      text,
      sourceConversationId
    });
    const existing = await this.store.list();
    const duplicate = existing.find((memory) =>
      memory.kind === "confirmed" && memory.text.toLowerCase() === normalized.text.toLowerCase()
    );
    if (duplicate) return duplicate;
    await this.store.put(normalized);
    return normalized;
  }

  async summarizeConversation(conversation) {
    if (!this.enabled || !conversation) return null;
    const text = summarizeMessages(conversation.messages);
    if (!text) return null;
    const summary = normalizeMemory({
      kind: "summary",
      text,
      sourceConversationId: conversation.id
    });
    const existing = await this.store.list();
    const duplicate = existing.find((memory) =>
      memory.kind === "summary" && memory.sourceConversationId === conversation.id
    );
    if (duplicate) summary.id = duplicate.id;
    await this.store.put(summary);
    return summary;
  }

  async relevant(query, limit = 6) {
    if (!this.enabled) return [];
    return retrieveRelevantMemories(await this.store.list(), query, limit);
  }

  delete(id) {
    return this.store.delete(id);
  }

  clear() {
    return this.store.clear();
  }
}
