export function summarizeMessages(messages, maxSentences = 3) {
  if (!Array.isArray(messages)) return "";
  const text = messages
    .filter((message) => message?.status === "complete" && typeof message.content === "string")
    .filter((message) => message.role === "user")
    .map((message) => message.content.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(-6)
    .join(" ");
  if (!text) return "";
  const sentences = text.match(/[^.!?\n]+[.!?]?/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [text];
  return sentences.slice(-maxSentences).join(" ").slice(0, 2000);
}
