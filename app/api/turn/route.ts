import { streamText, type ModelMessage } from "ai";
import { z } from "zod";
import { getWorld } from "@/lib/worlds";
import { buildInstructions } from "@/lib/game/prompt";
import { getTurnModel, costUsd } from "@/lib/ai/models";
import { WorldStateSchema } from "@/lib/game/state";
import { resolveTurn, type TurnResolution } from "@/lib/game/resolve";
import { encodeStateHeader, STATE_HEADER } from "@/lib/game/state-header";

// Vercel stops the function after this many seconds.
export const maxDuration = 30;

const MAX_HISTORY = 20; // messages sent to the model (~10 turns); caps cost
const MAX_ACTION_CHARS = 500; // longest player action we accept

// Runtime validation: TypeScript types vanish at runtime, so anything that
// arrives over the network is checked here before we use it.
const MessageSchema = z.object({
  role: z.enum(["player", "gm"]),
  text: z.string().max(4000),
});

// For now the browser sends the state; the schema is shared with the rest of
// the app. Later in stage 2 the server (Supabase) becomes the source of truth.

const BodySchema = z.object({
  worldId: z.string().max(100),
  messages: z.array(MessageSchema).min(1).max(200),
  state: WorldStateSchema,
});

function log(event: string, data: Record<string, unknown>) {
  console.log(JSON.stringify({ event, ...data }));
}

export async function POST(req: Request) {
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const { worldId, messages, state } = parsed.data;

  const last = messages[messages.length - 1];
  if (last.role !== "player" || last.text.trim().length === 0 || last.text.length > MAX_ACTION_CHARS) {
    return Response.json({ error: "Invalid action" }, { status: 400 });
  }

  const world = getWorld(worldId);
  if (!world) {
    return Response.json({ error: "Unknown world" }, { status: 404 });
  }

  // Keep only the most recent messages, and make sure the window starts with
  // a player message: some models reject a conversation that opens with the
  // assistant. The last message is a player's, so findIndex never returns -1.
  const recent = messages.slice(-MAX_HISTORY);
  const window = recent.slice(recent.findIndex((m) => m.role === "player"));

  // Our roles -> the model's roles.
  const history: ModelMessage[] = window.map((m) => ({
    role: m.role === "player" ? "user" : "assistant",
    content: m.text,
  }));

  const turnModel = getTurnModel();

  // Referee: propose a state change, validate it, retry once if needed.
  let resolution: TurnResolution;
  try {
    resolution = await resolveTurn({ world, state, history, model: turnModel });
  } catch (error) {
    // Network, auth or outage on the referee call: a clean 502, not a crash.
    log("turn_error", {
      model: turnModel.id,
      worldId,
      stage: "resolve",
      message: error instanceof Error ? error.message : String(error),
    });
    return Response.json({ error: "The game master is unavailable right now." }, { status: 502 });
  }
  log("resolve", {
    model: turnModel.id,
    status: resolution.status,
    attempts: resolution.attempts,
    errors: resolution.errors,
    outcome: resolution.outcome,
    change: resolution.change,
    stamina: resolution.state.stamina,
    ms: resolution.ms,
    inputTokens: resolution.inputTokens,
    outputTokens: resolution.outputTokens,
    costUsd: costUsd(turnModel.id, resolution.inputTokens, resolution.outputTokens),
  });

  const startedAt = Date.now();
  let firstChunkMs: number | null = null;

  const result = streamText({
    model: turnModel.model,
    providerOptions: turnModel.providerOptions,
    instructions: buildInstructions(world, resolution.state, resolution.outcome),
    messages: history,
    maxOutputTokens: 600,
    temperature: turnModel.temperature,
    // One short line instead of the default multi-screen stack trace.
    onError: ({ error }) => {
      log("turn_error", {
        model: turnModel.id,
        worldId,
        message: error instanceof Error ? error.message : String(error),
      });
    },
    // One structured log line per turn: the raw data for cost and latency.
    onEnd: ({ totalUsage, finishReason }) => {
      log("turn", {
        model: turnModel.id,
        worldId,
        firstChunkMs,
        ms: Date.now() - startedAt,
        inputTokens: totalUsage.inputTokens,
        outputTokens: totalUsage.outputTokens,
        reasoningTokens: totalUsage.outputTokenDetails.reasoningTokens,
        costUsd: costUsd(turnModel.id, totalUsage.inputTokens, totalUsage.outputTokens),
        finishReason,
      });
    },
  });

  // Wait for the first piece of text before answering. Once a response has
  // started, its status code is fixed at 200; waiting lets a failed model
  // call (bad key, outage) become a real error status instead of an empty 200.
  const iterator = result.textStream[Symbol.asyncIterator]();
  let first: IteratorResult<string>;
  try {
    first = await iterator.next();
  } catch {
    first = { done: true, value: undefined };
  }
  if (first.done) {
    return Response.json({ error: "The game master is unavailable right now." }, { status: 502 });
  }
  firstChunkMs = Date.now() - startedAt;

  // Hand the rest to the browser as plain UTF-8 text, chunk by chunk.
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(first.value));
    },
    async pull(controller) {
      const next = await iterator.next();
      if (next.done) controller.close();
      else controller.enqueue(encoder.encode(next.value));
    },
    async cancel() {
      await iterator.return?.(); // the player left: stop generating (and paying)
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      // The state after this turn; the browser updates its panel from it.
      [STATE_HEADER]: encodeStateHeader(resolution.state),
    },
  });
}
