import { updateMessageElement } from "./message-renderer.js";

const REASONING_TAGS = Object.freeze([
  { open: "<think>", close: "</think>" },
  { open: "<analysis>", close: "</analysis>" },
  { open: "<reasoning>", close: "</reasoning>" }
]);

export class ReasoningStreamParser {
  constructor() {
    this.pending = "";
    this.activeTag = null;
    this.answerStarted = false;
  }

  push(chunk) {
    if (typeof chunk !== "string") throw new TypeError("Stream chunks must be text.");
    let input = this.pending + chunk;
    this.pending = "";
    let answer = "";
    let reasoning = "";

    while (input) {
      const lowerInput = input.toLowerCase();
      const matches = REASONING_TAGS.flatMap((tag) => [
        { value: tag.open, opens: tag },
        { value: tag.close, closes: tag }
      ]).map((candidate) => ({
        ...candidate,
        index: lowerInput.indexOf(candidate.value)
      })).filter((candidate) => {
        if (candidate.index < 0) return false;
        if (candidate.closes) return this.activeTag === candidate.closes;
        return !this.activeTag
          && !this.answerStarted
          && `${answer}${input.slice(0, candidate.index)}`.trim() === "";
      })
        .sort((left, right) => left.index - right.index);
      const match = matches[0];

      if (match) {
        const preceding = input.slice(0, match.index);
        if (this.activeTag) reasoning += preceding;
        else {
          answer += preceding;
          if (preceding.trim()) this.answerStarted = true;
        }
        input = input.slice(match.index + match.value.length);
        if (match.opens && !this.activeTag) this.activeTag = match.opens;
        else if (match.closes && this.activeTag === match.closes) this.activeTag = null;
        continue;
      }

      const lastOpeningBracket = input.lastIndexOf("<");
      if (lastOpeningBracket >= 0) {
        const suffix = input.slice(lastOpeningBracket).toLowerCase();
        const isPartialTag = REASONING_TAGS.some(({ open, close }) =>
          [open, close].some((tag) => tag.startsWith(suffix) && suffix.length < tag.length)
        );
        if (isPartialTag) {
          const safeText = input.slice(0, lastOpeningBracket);
          if (this.activeTag) reasoning += safeText;
          else {
            answer += safeText;
            if (safeText.trim()) this.answerStarted = true;
          }
          this.pending = input.slice(lastOpeningBracket);
          break;
        }
      }

      if (this.activeTag) reasoning += input;
      else {
        answer += input;
        if (input.trim()) this.answerStarted = true;
      }
      break;
    }

    return { answer, reasoning };
  }

  finish() {
    const tail = this.pending;
    this.pending = "";
    return this.activeTag
      ? { answer: "", reasoning: tail, incomplete: true }
      : { answer: tail, reasoning: "", incomplete: false };
  }
}

export class StreamingMessage {
  constructor(message, element, onUpdate = () => {}) {
    if (message.role !== "assistant" || message.status !== "streaming") {
      throw new TypeError("A streaming message must be an assistant message with streaming status.");
    }
    this.message = message;
    this.element = element;
    this.onUpdate = onUpdate;
  }

  appendChunk(chunk) {
    if (this.message.status !== "streaming") throw new Error("Cannot append to a finished message.");
    if (typeof chunk !== "string") throw new TypeError("Stream chunks must be text.");
    this.message.content += chunk;
    this.update();
    return this;
  }

  appendReasoning(chunk) {
    if (this.message.status !== "streaming") throw new Error("Cannot append to a finished message.");
    if (typeof chunk !== "string") throw new TypeError("Reasoning chunks must be text.");
    this.message.reasoning = (this.message.reasoning ?? "") + chunk;
    this.update();
    return this;
  }

  reset() {
    if (this.message.status !== "streaming") throw new Error("Cannot reset a finished message.");
    this.message.content = "";
    this.message.reasoning = "";
    this.update();
    return this;
  }

  finish() {
    if (this.message.status !== "streaming") throw new Error("Cannot finish a message that is no longer streaming.");
    this.message.status = "complete";
    this.update();
    return this.message;
  }

  fail(error) {
    if (this.message.status !== "streaming") throw new Error("Cannot fail a message that is no longer streaming.");
    this.message.status = "error";
    this.message.errorMessage = error instanceof Error ? error.message : String(error || "The response could not be completed.");
    this.update();
    return this.message;
  }

  cancel(message = "Generation stopped.") {
    if (this.message.status !== "streaming") throw new Error("Cannot cancel a message that is no longer streaming.");
    this.message.status = "cancelled";
    this.message.errorMessage = message;
    this.update();
    return this.message;
  }

  update() {
    updateMessageElement(this.element, this.message);
    this.onUpdate(this.message);
  }
}
