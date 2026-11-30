import "server-only";
import { db } from "./supabase";
import { WorldStateSchema, type StateChange, type WorldState } from "@/lib/game/state";
import { ledgerOf, type TurnText } from "@/lib/game/history";

// Database access for game sessions and turns. Server only.

export type Session = {
  id: string;
  worldId: string;
  state: WorldState;
  summary: string;
  summaryThrough: number; // turns 1..summaryThrough are in `summary`
  turnCount: number;
};

type SessionRow = {
  id: string;
  world_id: string;
  state: unknown;
  summary: string;
  summary_through: number;
  turn_count: number;
};
const SESSION_COLUMNS = "id, world_id, state, summary, summary_through, turn_count";

// The database hands back plain JSON: check the state before trusting it.
function toSession(row: SessionRow): Session {
  return {
    id: row.id,
    worldId: row.world_id,
    state: WorldStateSchema.parse(row.state),
    summary: row.summary,
    summaryThrough: row.summary_through,
    turnCount: row.turn_count,
  };
}

export async function createSession(worldId: string, state: WorldState): Promise<Session> {
  const { data, error } = await db()
    .from("sessions")
    .insert({ world_id: worldId, state })
    .select(SESSION_COLUMNS)
    .single();
  if (error) throw new Error(`createSession: ${error.message}`);
  return toSession(data as SessionRow);
}

export async function getSession(id: string): Promise<Session | null> {
  const { data, error } = await db().from("sessions").select(SESSION_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`getSession: ${error.message}`);
  return data ? toSession(data as SessionRow) : null;
}

// The most recent `limit` turns, oldest first.
export async function getRecentTurns(sessionId: string, limit: number): Promise<TurnText[]> {
  const { data, error } = await db()
    .from("turns")
    .select("turn_number, player_text, narration, outcome, change")
    .eq("session_id", sessionId)
    .order("turn_number", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`getRecentTurns: ${error.message}`);
  return (data ?? []).reverse().map((r) => ({
    turnNumber: r.turn_number,
    playerText: r.player_text,
    narration: r.narration,
    outcome: r.outcome, // the referee reads its own decisions...
    ledger: ledgerOf(r.change), // ...and what each one changed
  }));
}

// Turns from `fromTurn` to `toTurn` (inclusive), oldest first.
export async function getTurnRange(sessionId: string, fromTurn: number, toTurn: number): Promise<TurnText[]> {
  const { data, error } = await db()
    .from("turns")
    .select("turn_number, player_text, narration")
    .eq("session_id", sessionId)
    .gte("turn_number", fromTurn)
    .lte("turn_number", toTurn)
    .order("turn_number", { ascending: true });
  if (error) throw new Error(`getTurnRange: ${error.message}`);
  return (data ?? []).map((r) => ({ turnNumber: r.turn_number, playerText: r.player_text, narration: r.narration }));
}

// Stores a new summary covering turns 1..newThrough, but only if nobody else
// moved the summary since we read it (same optimistic lock as saveTurn).
export async function saveSummary(sessionId: string, oldThrough: number, newThrough: number, summary: string) {
  const { error } = await db()
    .from("sessions")
    .update({ summary, summary_through: newThrough })
    .eq("id", sessionId)
    .eq("summary_through", oldThrough);
  if (error) throw new Error(`saveSummary: ${error.message}`);
}

export type TurnToSave = {
  playerText: string;
  narration: string;
  outcome: string;
  status: "applied" | "rejected" | "invalid";
  change: StateChange | null;
  stateAfter: WorldState;
  attempts: number;
  model: string;
  refereeMs: number;
  refereeInputTokens: number;
  refereeOutputTokens: number;
  narrationFirstChunkMs: number | null;
  narrationMs: number;
  narrationInputTokens: number | null;
  narrationOutputTokens: number | null;
  costUsd: number | null;
};

// Thrown when another request saved a turn for this session first
// (e.g. the same game open in two tabs).
export class TurnConflictError extends Error {}

const UNIQUE_VIOLATION = "23505"; // Postgres error code

// Saves turn N+1 and moves the session to its new state.
// 1. Insert the turn. unique (session_id, turn_number) means only one request
//    can ever write turn N+1: a second one gets a unique violation.
// 2. Update the session only if it is still at turn N (optimistic lock).
// Not one transaction: if step 2 fails after step 1, the turn row exists but
// the session did not move. Rare; a Postgres function could make it atomic.
export async function saveTurn(session: Session, turn: TurnToSave): Promise<void> {
  const turnNumber = session.turnCount + 1;
  const { error: insertError } = await db().from("turns").insert({
    session_id: session.id,
    turn_number: turnNumber,
    player_text: turn.playerText,
    narration: turn.narration,
    outcome: turn.outcome,
    status: turn.status,
    change: turn.change,
    state_after: turn.stateAfter,
    attempts: turn.attempts,
    model: turn.model,
    referee_ms: turn.refereeMs,
    referee_input_tokens: turn.refereeInputTokens,
    referee_output_tokens: turn.refereeOutputTokens,
    narration_first_chunk_ms: turn.narrationFirstChunkMs,
    narration_ms: turn.narrationMs,
    narration_input_tokens: turn.narrationInputTokens,
    narration_output_tokens: turn.narrationOutputTokens,
    cost_usd: turn.costUsd,
  });
  if (insertError) {
    if (insertError.code === UNIQUE_VIOLATION) throw new TurnConflictError(`Turn ${turnNumber} was already saved`);
    throw new Error(`saveTurn (insert): ${insertError.message}`);
  }

  const { data, error } = await db()
    .from("sessions")
    .update({ state: turn.stateAfter, turn_count: turnNumber, updated_at: new Date().toISOString() })
    .eq("id", session.id)
    .eq("turn_count", session.turnCount)
    .select("id");
  if (error) throw new Error(`saveTurn (update): ${error.message}`);
  if (!data || data.length === 0) throw new TurnConflictError(`Session moved past turn ${session.turnCount}`);
}
