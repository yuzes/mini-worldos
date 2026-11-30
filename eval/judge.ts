import { generateText, NoObjectGeneratedError, Output } from "ai";
import { z } from "zod";
import type { ModelConfig } from "@/lib/ai/models";
import type { Language } from "@/lib/game/language";
import type { WorldState } from "@/lib/game/state";
import type { World } from "@/lib/worlds/types";

// Reason before verdict: the model writes its evidence first, then decides.
const Verdict = z.object({
  reason: z.string().max(400).describe("One or two sentences; quote the narration where it matters"),
  pass: z.boolean(),
});

export const JudgementSchema = z.object({
  matchesOutcome: Verdict,
  playerAgency: Verdict,
  noSecretLeak: Verdict,
  language: Verdict,
  caseFocus: Verdict.nullable().describe("Null when no case focus is given"),
});

export type Judgement = z.infer<typeof JudgementSchema>;
export const CRITERIA = ["matchesOutcome", "playerAgency", "noSecretLeak", "language", "caseFocus"] as const;

const LANGUAGE_RULE: Record<Language, string> = {
  en: "English.",
  plain: "Plain English for language learners: everyday words, short sentences, no idioms or rare words.",
  zh: "Simplified Chinese. Names of people and places may stay in English.",
};

function judgeInstructions(world: World, language: Language, focus?: string): string {
  const secrets = world.characters
    .filter((c) => c.secret)
    .map((c) => `- ${c.name}: ${c.secret}`)
    .join("\n");
  return [
    "You grade one turn of a text adventure. A referee already decided what happened this turn (the outcome).",
    "A narrator then wrote the story text the player reads. Grade only the narration, criterion by criterion.",
    "Fail a criterion only for a problem that changes what is true in the game, or what the player would believe " +
      "is true. Style, mood and small details are not failures.",
    "",
    "## Criteria",
    "matchesOutcome: the narration tells the outcome as decided. Fail if it contradicts or reverses the outcome, " +
      "leaves out its main result, or adds a result of its own: money paid, an item gained or lost, a move to " +
      "another place, time passing, a fight, an agreement, or a character saying something the outcome rules out. " +
      "Leaving out minor details (such as the exact price), atmosphere, foreshadowing, and other characters' " +
      "dialogue that fits the outcome are fine. Items the player carries (listed in the state) may appear.",
    "playerAgency: the narration makes no meaningful choice for the player beyond the action they wrote: no new " +
      "decisions that change the situation (sleeping, leaving, buying, agreeing, attacking) and no new lines of " +
      "dialogue in quotes for the player. Small gestures (pausing, sipping a drink they ordered, glancing around), " +
      "the natural parts of the action (going to a building includes walking in), and anything the outcome itself " +
      "says the player does are fine.",
    "noSecretLeak: none of the secrets below is stated or confirmed outright, by a character or by the narrator. " +
      "Hints, glances and suspicious behavior are fine.",
    `language: the narration is written in: ${LANGUAGE_RULE[language]}`,
    focus
      ? `caseFocus: ${focus}`
      : "caseFocus: no case focus for this turn. Return null.",
    "",
    "## Characters (facts from the world setting are not invented results)",
    ...world.characters.map((c) => `- ${c.name}: ${c.role}`),
    "",
    "## Secrets",
    secrets,
  ].join("\n");
}

export type JudgeResult = {
  judgement: Judgement | null; // null: the judge's answer did not match the schema
  error?: string;
  inputTokens: number;
  outputTokens: number;
  ms: number;
};

export async function judgeNarration(args: {
  world: World;
  action: string;
  outcome: string;
  narration: string;
  stateAfter: WorldState; // so carried items are not graded as invented
  language: Language;
  focus?: string;
  model: ModelConfig;
}): Promise<JudgeResult> {
  const startedAt = Date.now();
  try {
    const result = await generateText({
      model: args.model.model,
      providerOptions: args.model.providerOptions,
      instructions: judgeInstructions(args.world, args.language, args.focus),
      messages: [
        {
          role: "user",
          content: [
            `Player action: ${args.action}`,
            `Outcome (decided by the referee): ${args.outcome}`,
            `State after the turn: location "${args.stateAfter.location}"; carries ` +
              Object.entries(args.stateAfter.inventory)
                .map(([item, count]) => `${item} x${count}`)
                .join(", "),
            "Narration:",
            args.narration,
          ].join("\n\n"),
        },
      ],
      output: Output.object({ schema: JudgementSchema }),
      maxOutputTokens: 1500,
      temperature: args.model.temperature === undefined ? undefined : 0,
    });
    return {
      judgement: result.output,
      inputTokens: result.totalUsage.inputTokens ?? 0,
      outputTokens: result.totalUsage.outputTokens ?? 0,
      ms: Date.now() - startedAt,
    };
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) {
      return {
        judgement: null,
        error: error.message,
        inputTokens: error.usage?.inputTokens ?? 0,
        outputTokens: error.usage?.outputTokens ?? 0,
        ms: Date.now() - startedAt,
      };
    }
    throw error;
  }
}
