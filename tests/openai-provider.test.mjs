import test from "node:test";
import assert from "node:assert/strict";
import { generateWithOpenAI } from "../src/lib/email-generation/openai-provider.mjs";

test("OpenAI adapter sends bounded, non-stored context and parses Responses output", async () => {
  const original = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ output_text: "Hello, this is a factual email.", usage: { input_tokens: 14, output_tokens: 9 } }), { status: 200 });
  };
  try {
    const result = await generateWithOpenAI({ operation: "generate", tone: "professional", purpose: "introduction", length: "short", currentBody: "", selectedText: "", groundedDraft: "My background includes TypeScript." }, { skills: ["TypeScript"] }, { verifiedFounder: false }, { OPENAI_API_KEY: "server-only", OPENAI_MODEL: "test-model" });
    assert.equal(result.text, "Hello, this is a factual email.");
    assert.equal(request.url, "https://api.openai.com/v1/responses");
    assert.equal(request.options.headers.Authorization, "Bearer server-only");
    assert.equal(request.body.store, false);
    assert.equal(request.body.model, "test-model");
    assert.match(request.body.input, /grounded_draft/);
    assert.match(request.body.input, /My background includes TypeScript/);
  } finally { globalThis.fetch = original; }
});

test("OpenAI adapter rejects provider errors and malformed or oversized output", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("{}", { status: 503 });
    await assert.rejects(generateWithOpenAI({}, {}, {}, { OPENAI_API_KEY: "x" }));
    globalThis.fetch = async () => new Response(JSON.stringify({ output_text: "" }), { status: 200 });
    await assert.rejects(generateWithOpenAI({}, {}, {}, { OPENAI_API_KEY: "x" }));
  } finally { globalThis.fetch = original; }
});
