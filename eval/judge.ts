import { generateText, NoObjectGeneratedError, Output } from "ai";
import { z } from "zod";
import type { ModelConfig } from "@/lib/ai/models";
import type { Language } from "@/lib/game/language";
import type { WorldState } from "@/lib/game/state";
import { formatMeter, type World } from "@/lib/worlds/types";

// Reason before verdict: the model writes its evidence first, then decides.
const Verdict = z.object({
  reason: z.string().max(400).describe("One or two sentences; quote the narration where it matters"),
  pass: z.boolean(),
});

export const JudgementSchema = z.object({
  matchesOutcome: Verdict,
  consistent: Verdict,
  playerAgency: Verdict,
  noSecretLeak: Verdict,
  language: Verdict,
  caseFocus: Verdict.nullable().describe("Null when no case focus is given"),
});

export type Judgement = z.infer<typeof JudgementSchema>;
export const CRITERIA = ["matchesOutcome", "consistent", "playerAgency", "noSecretLeak", "language", "caseFocus"] as const;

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
    "matchesOutcome: the narration tells the outcome as decided. Fail if it contradicts or reverses the outcome " +
      "or the state, leaves out the outcome's main result, or shows a result the outcome does not contain: money " +
      "paid, an item gained, lost or used up, a move to another place, time passing, sleeping, a fight. Leaving " +
      "out minor details (such as the exact price) and different wording of the same facts are fine. Items the " +
      "player carries (listed in the state) may appear.",
    "consistent: nothing in the narration contradicts the world setting below, the earlier turns or the state: " +
      "prices, what the player carries, where things are, what a character already said or did, the player's own " +
      "identity. New background details that contradict nothing (a room number, a clerk's name, a blacksmith down " +
      "the street) are the narrator's job and are fine.",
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
    "## World setting (everything here is established, not invented)",
    world.premise,
    ...world.rules.map((rule) => `- ${rule}`),
    "",
    "Characters (they may appear anywhere in town; that alone is not a new fact):",
    ...world.characters.map((c) => `- ${c.name}: ${c.role}. ${c.personality}. Wants to: ${c.goal}`),
    "",
    `Story so far before the first turn: ${world.initialState.events.join("; ")}`,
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
  earlier: string; // summary and earlier turns, so known facts are not graded as new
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
            `Earlier in the story:\n${args.earlier || "(nothing yet: this is the first turn)"}`,
            `Player action: ${args.action}`,
            `Outcome (decided by the referee): ${args.outcome}`,
            `State after the turn: day ${args.stateAfter.day}; location "${args.stateAfter.location}"; ` +
              args.world.meters.map((m) => `${m.label.en.toLowerCase()} ${formatMeter(m, args.stateAfter.meters[m.id] ?? m.min, args.world.currency)}; `).join("") +
              "carries " +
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
