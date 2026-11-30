import type { LanguageModel, streamText } from "ai";
import { google, type GoogleLanguageModelOptions } from "@ai-sdk/google";
import { openai, type OpenAILanguageModelResponsesOptions } from "@ai-sdk/openai";

// All model choices live here so the route and the eval script agree.
// Ids come from .env.local when set, otherwise the defaults below.
// `||` (not `??`) so an empty value like `OPENAI_MODEL=` also falls back.
const CHEAP_MODEL_ID = process.env.GOOGLE_GENERATIVE_AI_MODEL || "gemini-3.1-flash-lite";
const STRONG_MODEL_ID = process.env.OPENAI_MODEL || "gpt-6.2-sol";

// USD per 1M tokens, checked 2026-11-28 against
// https://ai.google.dev/gemini-api/docs/pricing and
// https://developers.openai.com/api/docs/pricing. Reasoning/thinking tokens
// are billed as output. Unknown ids get no price, so cost is logged as null.
const PRICES: Record<string, { input: number; output: number }> = {
  "gemini-3.1-flash-lite": { input: 0.25, output: 1.5 },
  "gpt-6.2-sol": { input: 2.0, output: 10.0 },
};

type ProviderOptions = Parameters<typeof streamText>[0]["providerOptions"];

export type ModelConfig = {
  key: ModelKey;
  id: string;
  model: LanguageModel;
  providerOptions: ProviderOptions;
  temperature?: number; // GPT-6+ ignores temperature, so only Gemini sets it
};

export type ModelKey = "cheap" | "strong";

export const MODELS: Record<ModelKey, ModelConfig> = {
  cheap: {
    key: "cheap",
    id: CHEAP_MODEL_ID,
    model: google(CHEAP_MODEL_ID),
    // Narration needs no deep reasoning; thinking tokens cost output price.
    providerOptions: {
      google: { thinkingConfig: { thinkingLevel: "minimal" } } satisfies GoogleLanguageModelOptions,
    },
    temperature: 0.9,
  },
  strong: {
    key: "strong",
    id: STRONG_MODEL_ID,
    model: openai(STRONG_MODEL_ID),
    // GPT-6.2 Sol does not support "none"; "low" is its cheapest setting.
    providerOptions: {
      openai: { reasoningEffort: "low" } satisfies OpenAILanguageModelResponsesOptions,
    },
  },
};

const modelFromEnv = (value: string | undefined, fallback: ModelConfig): ModelConfig =>
  value === "strong" ? MODELS.strong : value === "cheap" ? MODELS.cheap : fallback;

// Which model plays the game master in the app. TURN_MODEL=strong switches it.
export function getTurnModel(): ModelConfig {
  return modelFromEnv(process.env.TURN_MODEL, MODELS.cheap);
}

// The two calls of a turn can use different models: state correctness comes
// from the referee, prose quality from the narrator. Both default to
// TURN_MODEL.
export function getRefereeModel(): ModelConfig {
  return modelFromEnv(process.env.REFEREE_MODEL, getTurnModel());
}

export function getNarratorModel(): ModelConfig {
  return modelFromEnv(process.env.NARRATOR_MODEL, getTurnModel());
}

export function costUsd(modelId: string, inputTokens = 0, outputTokens = 0): number | null {
  const price = PRICES[modelId];
  if (!price) return null;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
