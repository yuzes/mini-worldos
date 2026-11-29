import { generateText } from "ai";
import type { World } from "@/lib/worlds/types";
import type { ModelConfig } from "@/lib/ai/models";
import { buildSummaryInstructions } from "./prompt";
import type { TurnText } from "./history";

// Memory policy: the model always sees at least the last `keepRecent` turns
// word for word. Once `keepRecent + batch` turns are unsummarized, the oldest
// `batch` of them are folded into the running summary. So the raw history
// stays between 8 and 17 turns instead of growing forever.
export const MEMORY = { keepRecent: 8, batch: 10 } as const;

// After turn `turnCount` is saved: which turns, if any, to summarize now.
export function planSummary(turnCount: number, summaryThrough: number): { from: number; to: number } | null {
  if (turnCount - summaryThrough < MEMORY.keepRecent + MEMORY.batch) return null;
  return { from: summaryThrough + 1, to: summaryThrough + MEMORY.batch };
}

// The turns the model still sees word for word: everything after the summary.
// (Normally at most 17; the cap is a safety net if a summary failed.)
export const MAX_UNSUMMARIZED_TURNS = 30;

export async function summarize(args: {
  world: World;
  previousSummary: string;
  turns: TurnText[];
  model: ModelConfig;
}): Promise<{ summary: string; inputTokens: number; outputTokens: number; ms: number }> {
  const startedAt = Date.now();
  const transcript = args.turns
    .map((t) => `Turn ${t.turnNumber}\nPlayer: ${t.playerText}\nStory: ${t.narration}`)
    .join("\n\n");
  const result = await generateText({
    model: args.model.model,
    providerOptions: args.model.providerOptions,
    instructions: buildSummaryInstructions(args.world),
    prompt: `Previous summary:\n${args.previousSummary.trim() || "(none yet)"}\n\nTurns to add:\n${transcript}`,
    maxOutputTokens: 500,
    temperature: args.model.temperature === undefined ? undefined : 0.2,
  });
  return {
    summary: result.text.trim(),
    inputTokens: result.totalUsage.inputTokens ?? 0,
    outputTokens: result.totalUsage.outputTokens ?? 0,
    ms: Date.now() - startedAt,
  };
}
