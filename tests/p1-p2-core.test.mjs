import assert from "node:assert/strict";
import {
  DEFAULT_GENERATION_CONFIG,
  SYSTEM_PROMPT,
  buildContextMessages,
  getModelStopSequences,
  normalizeGenerationConfig
} from "../JS/AI/generation-config.js";
import {
  PERFORMANCE_MODES,
  createResourcePlan,
  assessModelFit,
  detectDeviceTier
} from "../JS/AI/resource-estimator.js";

const conversation = [];
for (let index = 1; index <= 20; index += 1) {
  conversation.push(
    { role: "user", content: `question ${index}`, status: "complete" },
    { role: "assistant", content: `answer ${index}`, status: "complete" }
  );
}

const bounded = buildContextMessages(conversation, {
  ...DEFAULT_GENERATION_CONFIG,
  contextMessageLimit: 6
});
assert.equal(bounded[0].role, "system");
assert.equal(bounded[0].content, SYSTEM_PROMPT);
assert.equal(bounded.length, 7);
assert.equal(bounded[1].content, "question 18");
assert.equal(bounded.at(-1).content, "answer 20");

const orphanBeforeSlice = [
  { role: "assistant", content: "orphan", status: "complete" },
  { role: "user", content: "first", status: "complete" },
  { role: "assistant", content: "second", status: "complete" }
];
const pairs = buildContextMessages(orphanBeforeSlice, {
  ...DEFAULT_GENERATION_CONFIG,
  contextMessageLimit: 24
});
assert.deepEqual(pairs.map((message) => message.role), ["system", "user", "assistant"]);

const messagesAfterCancelledTurns = buildContextMessages([
  { role: "user", content: "xin chào", status: "complete" },
  { role: "assistant", content: "!!!!!!!!", status: "cancelled" },
  { role: "user", content: "là sao", status: "complete" },
  { role: "assistant", content: "!!!!!!!!", status: "cancelled" },
  { role: "user", content: "alo", status: "complete" }
], {
  ...DEFAULT_GENERATION_CONFIG,
  contextMessageLimit: 24
});
assert.deepEqual(messagesAfterCancelledTurns, [
  { role: "system", content: SYSTEM_PROMPT },
  { role: "user", content: "alo" }
]);

const mixedTurnHistory = buildContextMessages([
  { role: "user", content: "good question" },
  { role: "assistant", content: "good answer" },
  { role: "user", content: "unanswered after failure" },
  { role: "user", content: "current question" }
], {
  ...DEFAULT_GENERATION_CONFIG,
  contextMessageLimit: 24
});
assert.deepEqual(mixedTurnHistory.slice(1), [
  { role: "user", content: "good question" },
  { role: "assistant", content: "good answer" },
  { role: "user", content: "current question" }
]);

const normalized = normalizeGenerationConfig({
  contextMessageLimit: 999,
  maxTokens: -1,
  temperature: 8,
  topP: -1,
  topK: 500,
  repeatPenalty: 0,
  frequencyPenalty: 9
});
assert.equal(normalized.contextMessageLimit, 200);
assert.equal(normalized.maxTokens, 64);
assert.equal(normalized.temperature, 2);
assert.equal(normalized.topP, 0);
assert.equal(normalized.topK, 200);
assert.equal(normalized.repeatPenalty, 1);
assert.equal(normalized.frequencyPenalty, 2);

assert.ok(getModelStopSequences("Llama-3.2").includes("<|eot_id|>"));
assert.ok(getModelStopSequences("Qwen2.5").includes("<|im_end|>"));

const ecoPlan = createResourcePlan({
  model: { estimatedVramMb: 376.06, configuration: { contextWindow: 4096 } },
  mode: PERFORMANCE_MODES.ECO,
  navigatorObject: { deviceMemory: 3 }
});
assert.equal(ecoPlan.contextWindow, 2048);
assert.equal(ecoPlan.deviceTier, "low");
assert.equal(detectDeviceTier({ deviceMemory: 16 }), "high");
assert.equal(assessModelFit(ecoPlan, { workerSupported: true, secureContext: true }).safe, true);
const oversizedLowTierPlan = createResourcePlan({
  model: { estimatedVramMb: 879.04 },
  mode: PERFORMANCE_MODES.ECO,
  navigatorObject: { deviceMemory: 3 }
});
assert.equal(assessModelFit(oversizedLowTierPlan, { workerSupported: true, secureContext: true }).safe, true);
assert.equal(assessModelFit(oversizedLowTierPlan, { workerSupported: true, secureContext: true }).requiresConfirmation, true);

const performancePlan = createResourcePlan({
  mode: PERFORMANCE_MODES.PERFORMANCE,
  navigatorObject: { deviceMemory: 3 }
});
assert.equal(
  assessModelFit(performancePlan, { workerSupported: true, secureContext: true }).requiresConfirmation,
  true
);

console.log("P1/P2 core tests passed.");
