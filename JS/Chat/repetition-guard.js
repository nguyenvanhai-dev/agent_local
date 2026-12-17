export function findRepetitionStart(text) {
  if (typeof text !== "string" || text.length < 24) return -1;
  const punctuationRun = /([^\p{L}\p{N}\s])\1{23,}/u.exec(text);
  if (punctuationRun) return punctuationRun.index;

  const recent = text.slice(-240);
  for (let size = 8; size <= 48; size += 1) {
    const tail = recent.slice(-size * 3);
    if (tail.length < size * 3) continue;
    const unit = tail.slice(-size);
    if (
      tail.slice(-size * 2, -size) === unit
      && tail.slice(-size * 3, -size * 2) === unit
      && /[\p{L}\p{N}]/u.test(unit)
    ) {
      return text.length - size * 3;
    }
  }
  return -1;
}
