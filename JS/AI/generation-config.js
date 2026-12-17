export const SYSTEM_PROMPT =
  "You are VWU AI, a private local assistant. Answer accurately, concisely, and in the user's language. " +
  "Preserve code and technical terms. Do not claim access to tools or files you do not have.";

export const DEFAULT_GENERATION_CONFIG = Object.freeze({
  contextMessageLimit: 24,
  maxTokens: 1024,
  temperature: 0.7,
  topP: 0.9,
  topK: 40,
  repeatPenalty: 1.08,
  frequencyPenalty: 0,
  presencePenalty: 0
});

export function normalizeGenerationConfig(input = {}) {
  const numberInRange = (value, fallback, minimum, maximum) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback;
  };
  return {
    contextMessageLimit: Math.floor(numberInRange(input.contextMessageLimit, DEFAULT_GENERATION_CONFIG.contextMessageLimit, 4, 200)),
    maxTokens: Math.floor(numberInRange(input.maxTokens, DEFAULT_GENERATION_CONFIG.maxTokens, 64, 4096)),
    temperature: numberInRange(input.temperature, DEFAULT_GENERATION_CONFIG.temperature, 0, 2),
    topP: numberInRange(input.topP, DEFAULT_GENERATION_CONFIG.topP, 0, 1),
    topK: Math.floor(numberInRange(input.topK, DEFAULT_GENERATION_CONFIG.topK, 0, 200)),
    repeatPenalty: numberInRange(input.repeatPenalty, DEFAULT_GENERATION_CONFIG.repeatPenalty, 1, 2),
    frequencyPenalty: numberInRange(input.frequencyPenalty, DEFAULT_GENERATION_CONFIG.frequencyPenalty, -2, 2),
    presencePenalty: numberInRange(input.presencePenalty, DEFAULT_GENERATION_CONFIG.presencePenalty, -2, 2)
  };
}

export function buildContextMessages(messages, config = DEFAULT_GENERATION_CONFIG) {
  if (!Array.isArray(messages)) throw new TypeError("Conversation messages must be an array.");
  const settings = normalizeGenerationConfig(config);
  const complete = messages.filter((message) =>
    message
    && (message.role === "user" || message.role === "assistant")
    && typeof message.content === "string"
  );
  const recent = complete.slice(-settings.contextMessageLimit);
  const pairs = [];

  for (let index = 0; index < recent.length; index += 1) {
    const message = recent[index];
    if (message.role === "user") {
      pairs.push({ role: "user", content: message.content });
      const next = recent[index + 1];
      if (next?.role === "assistant") {
        pairs.push({ role: "assistant", content: next.content });
        index += 1;
      }
    }
  }

  return [{ role: "system", content: SYSTEM_PROMPT }, ...pairs];
}

export function getModelStopSequences(modelId = "") {
  if (/qwen/i.test(modelId)) return ["<|im_end|>", "<|endoftext|>"];
  if (/llama/i.test(modelId)) return ["<|eot_id|>", "<|eom_id|>", "<|end_of_text|>"];
  if (/gemma/i.test(modelId)) return ["<end_of_turn>", "<eos>"];
  if (/smollm/i.test(modelId)) return ["<|im_end|>", "<|endoftext|>"];
  return ["<|endoftext|>", "</s>", "<eos>"];
}

export function getModelRequestOverrides(modelId = "") {
  return /^Qwen3-/i.test(modelId)
    ? { extra_body: { enable_thinking: false } }
    : {};
}
