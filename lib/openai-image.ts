/**
 * OpenAI GPT Image helpers shared by the generation pipeline and tests.
 *
 * `input_fidelity` is a GPT Image 1-era edit parameter. gpt-image-1 and
 * gpt-image-1.5 accept `high`; GPT Image 2 and later (including
 * gpt-image-2.6-sunburst and gpt-image-2.6-flare) always process inputs at
 * high fidelity and reject the field with HTTP 400.
 */

export function supportsOpenAIInputFidelity(model: string): boolean {
  const name = model.trim().toLowerCase();

  // gpt-image-1-mini only accepts `low`, so never send `high` for it.
  if (name === "gpt-image-1-mini" || name.startsWith("gpt-image-1-mini-")) {
    return false;
  }

  return (
    name === "gpt-image-1" ||
    name.startsWith("gpt-image-1-") ||
    name === "gpt-image-1.5" ||
    name.startsWith("gpt-image-1.5-")
  );
}
