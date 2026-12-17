function terms(text) {
  return new Set(String(text).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
}

export function retrieveRelevantMemories(memories, query, limit = 6) {
  if (!Array.isArray(memories) || typeof query !== "string") return [];
  const queryTerms = terms(query);
  if (!queryTerms.size) return memories.slice(0, limit);
  return memories
    .map((memory) => {
      const memoryTerms = terms(memory.text);
      let score = 0;
      queryTerms.forEach((term) => {
        if (memoryTerms.has(term)) score += 2;
        else if (memory.text.toLowerCase().includes(term)) score += 1;
      });
      if (memory.kind === "confirmed") score += 1;
      return { memory, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .map((entry) => entry.memory);
}
