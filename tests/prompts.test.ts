import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PROMPT_DEFINITIONS, PROMPT_NAMES } from "../src/prompts.js";

describe("MCP prompts", () => {
  it("exposes the three workflow prompts in registration order", () => {
    assert.deepEqual(PROMPT_NAMES, ["document_changes", "visual_qa", "tutorial_steps"]);
    for (const prompt of PROMPT_DEFINITIONS) {
      assert.ok(prompt.title.trim(), prompt.name + " needs a title");
      assert.ok(prompt.description.trim(), prompt.name + " needs a description");
    }
  });

  it("document_changes steers to diff/terminal/document with path-only results", () => {
    const prompt = PROMPT_DEFINITIONS.find((p) => p.name === "document_changes");
    assert.ok(prompt);
    const text = prompt.build({});
    assert.match(text, /capture_diff/);
    assert.match(text, /capture_terminal/);
    assert.match(text, /capture_document/);
    assert.match(text, /reviewers/);
    const focused = prompt.build({ audience: "customers", focus: "billing" });
    assert.match(focused, /customers/);
    assert.match(focused, /billing/);
  });

  it("visual_qa includes the URL, optional selector, and the no-interaction boundary", () => {
    const prompt = PROMPT_DEFINITIONS.find((p) => p.name === "visual_qa");
    assert.ok(prompt);
    const text = prompt.build({ url: "https://example.com/docs" });
    assert.match(text, /https:\/\/example\.com\/docs/);
    assert.match(text, /fullPage=true/);
    assert.match(text, /never drives the page/);
    const detailed = prompt.build({ url: "https://example.com", selector: "#pricing" });
    assert.match(detailed, /#pricing/);
  });

  it("tutorial_steps steers to capture_sequence and defaults the topic", () => {
    const prompt = PROMPT_DEFINITIONS.find((p) => p.name === "tutorial_steps");
    assert.ok(prompt);
    assert.match(prompt.build({}), /already in context/);
    const text = prompt.build({ topic: "deploy with docker" });
    assert.match(text, /deploy with docker/);
    assert.match(text, /capture_sequence/);
    assert.match(text, /capture_document/);
  });
});
