import { streamText } from "ai";
import { after } from "next/server";
import { z } from "zod";
import { getWorld } from "@/lib/worlds";
import { buildInstructions } from "@/lib/game/prompt";
import { costUsd, getNarratorModel, getRefereeModel, MODELS } from "@/lib/ai/models";
import { resolveTurn, type TurnResolution } from "@/lib/game/resolve";
import { encodeStateHeader, STATE_HEADER } from "@/lib/game/state-header";
import { turnsToModelHistory, turnsToRefereeHistory } from "@/lib/game/history";
import {
  getRecentTurns,
  getSession,
  getTurnRange,
  saveSummary,
  saveTurn,
  TurnConflictError,
  type Session,
} from "@/lib/db/sessions";
import { MAX_UNSUMMARIZED_TURNS, planSummary, summarize } from "@/lib/game/memory";
import { LANGUAGES } from "@/lib/game/language";
import { ACCESS_DENIED, requestHasAccess } from "@/lib/access";
import { checkLimits } from "@/lib/db/limits";

// Vercel stops the function after this many seconds.
export const maxDuration = 30;

const MAX_ACTION_CHARS = 500; // longest player action we accept

// The browser sends only which game and what the player does. State and
// history come from the database: the server is the source of truth, so
// editing the request in devtools cannot add money or rewrite the past.
const BodySchema = z.object({
  sessionId: z.uuid(),
  action: z.string().trim().min(1).max(MAX_ACTION_CHARS),
  language: z.enum(LANGUAGES).default("en"), // only the narration's language
});

function log(event: string, data: Record<string, unknown>) {
  console.log(JSON.stringify({ event, ...data }));
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));
const unavailable = () => Response.json({ error: "The game master is unavailable right now." }, { status: 502 });

export async function POST(req: Request) {
  if (!(await requestHasAccess(req))) return Response.json(ACCESS_DENIED, { status: 401 });

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const { sessionId, action, language } = parsed.data;

  // Spending guard: refuse the turn before any model call costs money.
  try {
    const blocked = await checkLimits("turn");
    if (blocked) return Response.json({ error: blocked }, { status: 429 });
  } catch (error) {
    log("turn_error", { stage: "limits", message: errorMessage(error) });
    return Response.json({ error: "The game is unavailable right now. / 游戏暂时不可用。" }, { status: 503 });
  }

  // Load the game: its state and the latest turns.
  let session: Session | null;
  let pastTurns;
  try {
    session = await getSession(sessionId);
    // Word for word: every turn not yet folded into the summary (8 to 17).
    const unsummarized = session ? Math.min(session.turnCount - session.summaryThrough, MAX_UNSUMMARIZED_TURNS) : 0;
    pastTurns = session && unsummarized > 0 ? await getRecentTurns(session.id, unsummarized) : [];
  } catch (error) {
    log("turn_error", { stage: "load", sessionId, message: errorMessage(error) });
    return Response.json({ error: "Saved games are unavailable right now." }, { status: 503 });
  }
  if (!session) {
    return Response.json({ error: "Saved game not found" }, { status: 404 });
  }
  const world = getWorld(session.worldId);
  if (!world) {
    return Response.json({ error: "Unknown world" }, { status: 404 });
  }

  // A finished game takes no more turns (and costs nothing): start a new one.
  if (session.state.ended) {
    return Response.json({ error: "This story has ended. Start a new game. / 故事已经结束，请开始新游戏。" }, { status: 409 });
  }

  const history = turnsToModelHistory(pastTurns, action);
  const refereeModel = getRefereeModel();
  const narratorModel = getNarratorModel();
  // One id for the saved row and the logs: "a" or "referee+narrator".
  const modelLabel = refereeModel.id === narratorModel.id ? refereeModel.id : `${refereeModel.id}+${narratorModel.id}`;

  // 1. Referee: propose a state change, validate it, retry once if needed.
  let resolution: TurnResolution;
  try {
    resolution = await resolveTurn({
      world,
      state: session.state,
      summary: session.summary,
      history: turnsToRefereeHistory(pastTurns, action), // its own past decisions, not the prose
      model: refereeModel,
    });
  } catch (error) {
    log("turn_error", { stage: "resolve", model: refereeModel.id, sessionId, message: errorMessage(error) });
    return unavailable();
  }
  log("resolve", {
    model: refereeModel.id,
    sessionId,
    status: resolution.status,
    attempts: resolution.attempts,
    errors: resolution.errors,
    outcome: resolution.outcome,
    change: resolution.change,
    ms: resolution.ms,
    inputTokens: resolution.inputTokens,
    outputTokens: resolution.outputTokens,
  });

  // 2. Narrator: tell the decided outcome, from the state after the turn.
  const startedAt = Date.now();
  const result = streamText({
    model: narratorModel.model,
    providerOptions: narratorModel.providerOptions,
    instructions: buildInstructions(world, resolution.state, resolution.outcome, session.summary, language),
    messages: history,
    maxOutputTokens: 600,
    temperature: narratorModel.temperature,
    onError: ({ error }) => {
      log("turn_error", { stage: "narrate", model: narratorModel.id, sessionId, message: errorMessage(error) });
    },
  });

  // Wait for the first piece of text before answering: once a response has
  // started its status is fixed at 200, so a failed model call must show up
  // here as a real error status.
  const iterator = result.textStream[Symbol.asyncIterator]();
  let first: IteratorResult<string>;
  try {
    first = await iterator.next();
  } catch {
    first = { done: true, value: undefined };
  }
  if (first.done) return unavailable();
  const firstChunkMs = Date.now() - startedAt;
  let narration = first.value;

  // 3. Stream the story. When it is complete, save the turn, and only then
  //    end the response: the browser applies the new state only after a
  //    complete stream, so screen and database always agree.
  const encoder = new TextEncoder();
  const savedSession = session; // narrowed to Session for the closures below
  let saved = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(first.value));
    },
    async pull(controller) {
      const next = await iterator.next();
      if (!next.done) {
        narration += next.value;
        controller.enqueue(encoder.encode(next.value));
        return;
      }

      const usage = await result.totalUsage;
      const narrationMs = Date.now() - startedAt;
      const refereeCost = costUsd(refereeModel.id, resolution.inputTokens, resolution.outputTokens);
      const narrationCost = costUsd(narratorModel.id, usage.inputTokens, usage.outputTokens);
      const totalCost = refereeCost === null || narrationCost === null ? null : refereeCost + narrationCost;
      try {
        await saveTurn(savedSession, {
          playerText: action,
          narration,
          outcome: resolution.outcome,
          status: resolution.status,
          change: resolution.change,
          stateAfter: resolution.state,
          attempts: resolution.attempts,
          model: modelLabel,
          refereeMs: resolution.ms,
          refereeInputTokens: resolution.inputTokens,
          refereeOutputTokens: resolution.outputTokens,
          narrationFirstChunkMs: firstChunkMs,
          narrationMs,
          narrationInputTokens: usage.inputTokens ?? null,
          narrationOutputTokens: usage.outputTokens ?? null,
          costUsd: totalCost,
        });
      } catch (error) {
        log("turn_error", {
          stage: "save",
          sessionId,
          conflict: error instanceof TurnConflictError,
          message: errorMessage(error),
        });
        controller.error(error); // the browser sees a failed stream and rolls the turn back
        return;
      }

      // One line per turn: the raw data for cost and latency.
      log("turn", {
        model: modelLabel,
        sessionId,
        language,
        turn: savedSession.turnCount + 1,
        firstChunkMs: resolution.ms + firstChunkMs, // what the player waits for the first word
        refereeMs: resolution.ms,
        narrationMs,
        inputTokens: resolution.inputTokens + (usage.inputTokens ?? 0),
        outputTokens: resolution.outputTokens + (usage.outputTokens ?? 0),
        costUsd: totalCost,
      });
      saved = true;
      controller.close();
    },
    async cancel() {
      await iterator.return?.(); // the player left: stop generating (and paying); nothing is saved
    },
  });

  // 4. After the response has finished: fold old turns into the summary if
  //    it is time. The player never waits for this. `after` also runs when the
  //    turn failed, so check that it was saved first.
  after(async () => {
    if (!saved) return;
    const turnCount = savedSession.turnCount + 1;
    const plan = planSummary(turnCount, savedSession.summaryThrough);
    if (!plan) return;
    try {
      const turns = await getTurnRange(savedSession.id, plan.from, plan.to);
      const s = await summarize({ world, previousSummary: savedSession.summary, turns, model: MODELS.cheap });
      await saveSummary(savedSession.id, savedSession.summaryThrough, plan.to, s.summary);
      log("summary", {
        sessionId,
        model: MODELS.cheap.id,
        turns: `${plan.from}-${plan.to}`,
        words: s.summary.split(/\s+/).length,
        ms: s.ms,
        inputTokens: s.inputTokens,
        outputTokens: s.outputTokens,
        costUsd: costUsd(MODELS.cheap.id, s.inputTokens, s.outputTokens),
      });
    } catch (error) {
      // Not fatal: the next turns still send the raw history (up to the cap),
      // and the summary is retried after the next turn.
      log("turn_error", { stage: "summary", sessionId, message: errorMessage(error) });
    }
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      // The state after this turn; the browser applies it once the stream completes.
      [STATE_HEADER]: encodeStateHeader(resolution.state),
    },
  });
}
