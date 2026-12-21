import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { supportsOpenAIInputFidelity } from "../lib/openai-image";

describe("supportsOpenAIInputFidelity", () => {
  it("keeps input_fidelity for GPT Image 1 and 1.5, including dated snapshots", () => {
    for (const model of [
      "gpt-image-1",
      "gpt-image-1-2025-04-23",
      "gpt-image-1.5",
      "gpt-image-1.5-2025-12-16",
    ]) {
      assert.equal(supportsOpenAIInputFidelity(model), true, model);
    }
  });

  it("omits input_fidelity for GPT Image 2 and later, including sunburst and flare", () => {
    for (const model of [
      "gpt-image-2",
      "gpt-image-2-2026-04-21",
      "gpt-image-2.5-flare",
      "gpt-image-2.5-sunburst",
      "gpt-image-2.6-flare",
      "gpt-image-2.6-sunburst",
      "gpt-image-3-preview",
    ]) {
      assert.equal(supportsOpenAIInputFidelity(model), false, model);
    }
  });

  it("does not send high input_fidelity for gpt-image-1-mini or non-OpenAI models", () => {
    for (const model of [
      "gpt-image-1-mini",
      "gpt-image-1-mini-2025-10-06",
      "chatgpt-image-latest",
      "dall-e-3",
      "gemini-2.5-flash-image",
    ]) {
      assert.equal(supportsOpenAIInputFidelity(model), false, model);
    }
  });
});
