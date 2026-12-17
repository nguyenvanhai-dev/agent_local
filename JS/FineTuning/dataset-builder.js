export function buildTrainingRow(messages, source = "conversation") {
  if (!Array.isArray(messages) || !messages.length) throw new TypeError("Training messages are required.");
  return {
    messages: messages
      .filter((message) => message?.role === "user" || message?.role === "assistant")
      .map((message) => ({ role: message.role, content: String(message.content ?? "") })),
    metadata: { source, exportedAt: new Date().toISOString() }
  };
}

export function exportJsonl(conversations) {
  if (!Array.isArray(conversations)) throw new TypeError("Conversations must be an array.");
  return conversations
    .map((conversation) => buildTrainingRow(conversation.messages))
    .filter((row) => row.messages.length >= 2)
    .map((row) => JSON.stringify(row))
    .join("\n");
}
