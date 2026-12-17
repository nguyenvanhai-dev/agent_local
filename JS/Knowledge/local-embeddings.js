export function createLocalEmbedding(text) {
  const terms = String(text).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  const vector = new Map();
  terms.forEach((term) => vector.set(term, (vector.get(term) || 0) + 1));
  return vector;
}

export function cosineSimilarity(left, right) {
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  left.forEach((value, term) => {
    leftNorm += value * value;
    const rightValue = right.get(term) || 0;
    dot += value * rightValue;
  });
  right.forEach((value) => { rightNorm += value * value; });
  if (!leftNorm || !rightNorm) return 0;
  return dot / Math.sqrt(leftNorm * rightNorm);
}
