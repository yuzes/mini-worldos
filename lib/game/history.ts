import type { ModelMessage } from "ai";
import type { Message } from "./types";

// The text of one stored turn: what the player did, what the referee decided
// (outcome), what the story said (narration), and what the turn changed in
// numbers (ledger, e.g. "money -15 (whiskey)").
export type TurnText = {
  turnNumber: number;
  playerText: string;
  narration: string;
  outcome?: string;
  ledger?: string;
};

// The meter changes of a stored turn, as one line. Reads the current shape
// ({ meterChanges: { money: { reason, delta } } }) and the one before meters
// ({ moneyCentsDelta, payment, staminaDelta }), since old turns are stored too.
export function ledgerOf(change: unknown): string | undefined {
  if (typeof change !== "object" || change === null) return undefined;
  const c = change as Record<string, unknown>;
  const parts: string[] = [];
  const add = (meter: string, delta: unknown, reason?: unknown) => {
    if (typeof delta !== "number" || delta === 0) return;
    parts.push(`${meter} ${delta > 0 ? "+" : ""}${delta}${typeof reason === "string" && reason ? ` (${reason})` : ""}`);
  };
  if (typeof c.meterChanges === "object" && c.meterChanges !== null) {
    for (const [meter, m] of Object.entries(c.meterChanges as Record<string, { reason?: unknown; delta?: unknown }>)) {
      add(meter, m?.delta, m?.reason);
    }
  } else {
    add("money", c.moneyCentsDelta, c.payment);
    add("stamina", c.staminaDelta);
  }
  return parts.length ? parts.join("; ") : undefined;
}

// For the browser: rebuild the chat after a refresh. Ids are stable per turn.
export function turnsToMessages(turns: TurnText[]): Message[] {
  return turns.flatMap((t) => [
    { id: `t${t.turnNumber}-player`, role: "player" as const, text: t.playerText },
    { id: `t${t.turnNumber}-gm`, role: "gm" as const, text: t.narration },
  ]);
}

// For the model: past turns as user/assistant pairs, then the new action.
// Always starts with a user message, as some models require.
export function turnsToModelHistory(turns: TurnText[], action: string): ModelMessage[] {
  return [
    ...turns.flatMap((t): ModelMessage[] => [
      { role: "user", content: t.playerText },
      { role: "assistant", content: t.narration },
    ]),
    { role: "user", content: action },
  ];
}

// For the referee: past turns as the referee's own decisions, not the
// narrator's prose, each with what it changed. Found by the eval: when a
// narration left a paid drink unserved, the referee read it as still open and
// charged it again; with outcomes alone it still guessed differently from run
// to run. "[Already counted: money -15 (whiskey)]" makes it a record.
export function turnsToRefereeHistory(turns: TurnText[], action: string): ModelMessage[] {
  return turnsToModelHistory(
    turns.map((t) => ({
      ...t,
      narration: `${t.outcome ?? t.narration}${t.ledger ? ` [Already counted: ${t.ledger}]` : ""}`,
    })),
    action,
  );
}
