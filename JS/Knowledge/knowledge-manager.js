import { chunkText } from "./chunker.js";
import { createLocalEmbedding, cosineSimilarity } from "./local-embeddings.js";

export class KnowledgeManager {
  constructor(database) {
    this.database = database;
  }

  async importText(name, text) {
    const sourceId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const records = chunkText(text).map((chunk, index) => ({
      id: `${sourceId}-${index}`,
      sourceName: name,
      text: chunk,
      createdAt: new Date().toISOString()
    }));
    for (const record of records) await this.database.putKnowledge(record);
    return records.length;
  }

  async retrieve(query, limit = 4) {
    const records = await this.database.getKnowledge();
    const queryEmbedding = createLocalEmbedding(query);
    return records
      .map((record) => ({
        record,
        score: cosineSimilarity(queryEmbedding, createLocalEmbedding(record.text))
      }))
      .filter((entry) => entry.score > 0)
      .sort((left, right) => right.score - left.score)
      .slice(0, limit)
      .map((entry) => entry.record);
  }

  clear() {
    return this.database.clearKnowledge();
  }
}
