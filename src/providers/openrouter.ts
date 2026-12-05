import type { ProviderDef } from "./types.ts";

/** OpenRouter — OpenAI-compatible endpoint. */
export const openrouter: ProviderDef = {
  id: "openrouter",
  name: "OpenRouter",
  baseUrl: "https://openrouter.ai/api/v1",
  requiresKey: true,
  docsUrl: "https://openrouter.ai/docs",
  headers: {"HTTP-Referer":"https://mythgram.local","X-Title":"Mythgram"},
  metaKey: "openrouter",
};

export default openrouter;
