import assert from "node:assert/strict";
import { normalizeMemory } from "../JS/Memory/memory-schema.js";
import { summarizeMessages } from "../JS/Memory/memory-summary.js";
import { retrieveRelevantMemories } from "../JS/Memory/memory-retriever.js";

const confirmed = normalizeMemory({
  kind: "confirmed",
  text: "The user prefers Vietnamese responses.",
  sourceConversationId: "chat-1"
});
assert.equal(confirmed.kind, "confirmed");
assert.equal(confirmed.text, "The user prefers Vietnamese responses.");

const summary = summarizeMessages([
  { role: "user", status: "complete", content: "I build a local AI app." },
  { role: "assistant", status: "complete", content: "Okay." },
  { role: "user", status: "complete", content: "I prefer short answers." }
], 2);
assert.match(summary, /local AI app/i);
assert.match(summary, /short answers/i);

const records = [
  { kind: "confirmed", text: "The project uses vanilla JavaScript" },
  { kind: "summary", text: "The user discussed offline deployment" }
];
const retrieved = retrieveRelevantMemories(records, "JavaScript deployment", 6);
assert.ok(retrieved.length > 0);
assert.equal(retrieved[0].text, "The project uses vanilla JavaScript");

console.log("P3 memory core tests passed.");
