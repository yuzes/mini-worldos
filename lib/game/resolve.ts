import { generateText, NoObjectGeneratedError, Output, type ModelMessage } from "ai";
import { z } from "zod";
import type { World } from "@/lib/worlds/types";
import type { ModelConfig } from "@/lib/ai/models";
import { applyStateChange, rulesFor, stateChangeSchemaFor, type StateChange, type WorldState } from "./state";
import { buildResolveInstructions } from "./prompt";

// What the referee (first model call) returns. `outcome` is a plain factual
// summary that the narrator (second call) turns into prose.
export type Resolution = { outcome: string; stateChange: StateChange };

// The schema is built per world: its stateChange has one field per meter.
function resolutionSchemaFor(world: World) {
  return z.object({
    outcome: z
      .string()
      .min(1)
      .max(400)
      .describe("One or two plain sentences, past tense: what actually happened because of the player's action"),
    stateChange: stateChangeSchemaFor(world.meters),
  });
}

export type ProposeResult = {
  resolution: Resolution | null; // null: the model's answer did not match the schema
  error?: string;
  inputTokens: number;
  outputTokens: number;
  ms: number;
};

// Ask the model what this action does to the world. It only *proposes*:
// the server validates the proposal with applyStateChange before using it.
export async function proposeResolution(args: {
  world: World;
  state: WorldState;
  summary?: string;
  history: ModelMessage[];
  model: ModelConfig;
}): Promise<ProposeResult> {
  const startedAt = Date.now();
  try {
    const result = await generateText({
      model: args.model.model,
      providerOptions: args.model.providerOptions,
      instructions: buildResolveInstructions(args.world, args.state, args.summary),
      messages: args.history,
      output: Output.object({ schema: resolutionSchemaFor(args.world) }),
      maxOutputTokens: 500,
      // Judging should be steady, not creative. GPT-6+ ignores temperature.
      temperature: args.model.temperature === undefined ? undefined : 0.2,
    });
    return {
      resolution: result.output,
      inputTokens: result.totalUsage.inputTokens ?? 0,
      outputTokens: result.totalUsage.outputTokens ?? 0,
      ms: Date.now() - startedAt,
    };
  } catch (error) {
    // Bad JSON or schema mismatch: report it instead of crashing the turn.
    if (NoObjectGeneratedError.isInstance(error)) {
      return {
        resolution: null,
        error: error.message,
        inputTokens: error.usage?.inputTokens ?? 0,
        outputTokens: error.usage?.outputTokens ?? 0,
        ms: Date.now() - startedAt,
      };
    }
    throw error; // network, auth, outage: a real failure of the turn
  }
}

// ---------------------------------------------------------------------------
// Step 2.3: propose -> validate -> (retry once with feedback) -> decide.
// ---------------------------------------------------------------------------

export type TurnResolution = {
  // applied: the change passed the rules and is in `state`
  // rejected: the rules refused the change twice; state unchanged
  // invalid: the model's answer did not match the schema twice; state unchanged
  status: "applied" | "rejected" | "invalid";
  outcome: string; // what the narrator should tell
  change: StateChange | null; // the change that was applied, if any
  state: WorldState; // state after this turn
  attempts: number;
  errors: string[];
  inputTokens: number;
  outputTokens: number;
  ms: number;
};

type ProposeFn = typeof proposeResolution;

// `propose` is a parameter so tests can pass a fake model.
export async function resolveTurn(
  args: { world: World; state: WorldState; summary?: string; history: ModelMessage[]; model: ModelConfig },
  propose: ProposeFn = proposeResolution,
): Promise<TurnResolution> {
  const rules = rulesFor(args.world);
  let messages = args.history;
  let inputTokens = 0;
  let outputTokens = 0;
  let ms = 0;
  let errors: string[] = [];
  let status: "rejected" | "invalid" = "invalid";

  for (let attempt = 1; attempt <= 2; attempt++) {
    const p = await propose({ ...args, history: messages });
    inputTokens += p.inputTokens;
    outputTokens += p.outputTokens;
    ms += p.ms;
    const totals = { attempts: attempt, inputTokens, outputTokens, ms };

    if (!p.resolution) {
      // Bad format: ask the same question again.
      status = "invalid";
      errors = [p.error ?? "Answer did not match the schema"];
      continue;
    }

    const applied = applyStateChange(args.state, p.resolution.stateChange, rules);
    if (applied.ok) {
      // What the rules did on their own (daily costs, a knockout) is added to
      // the outcome: the narrator tells it, and the referee's own history
      // (its past outcomes) remembers it.
      const outcome = [p.resolution.outcome, ...applied.notes].join(" ");
      // `errors` keeps why an earlier attempt failed, so logs show why it retried.
      return { status: "applied", outcome, change: p.resolution.stateChange, state: applied.state, errors, ...totals };
    }

    // Rules refused it: show the model its answer and why it was refused.
    status = "rejected";
    errors = applied.errors;
    messages = [
      ...args.history,
      { role: "assistant", content: JSON.stringify(p.resolution) },
      {
        role: "user",
        content:
          `The game rules rejected that stateChange: ${errors.join("; ")}. ` +
          "Return a corrected resolution. If the action cannot succeed, the outcome says it fails and nothing changes.",
      },
    ];
  }

  // Two failed attempts: keep the old state and say so plainly.
  const outcome =
    status === "rejected"
      ? `The player's action does not work out (${errors.join("; ")}). Nothing changes.`
      : "The result of the player's action is unclear. Nothing changes.";
  return { status, outcome, change: null, state: args.state, attempts: 2, errors, inputTokens, outputTokens, ms };
}
