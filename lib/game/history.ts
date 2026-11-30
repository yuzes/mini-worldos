import type { ModelMessage } from "ai";
import type { Message } from "./types";

// The text of one stored turn: what the player did, what the referee decided
// (outcome) and what the story said (narration).
export type TurnText = { turnNumber: number; playerText: string; narration: string; outcome?: string };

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
// narrator's prose. Found by the eval: when a narration left a paid drink
// unserved, the referee read it as still open and charged it again. Its own
// outcomes are a reliable ledger, and much shorter.
export function turnsToRefereeHistory(turns: TurnText[], action: string): ModelMessage[] {
  return turnsToModelHistory(
    turns.map((t) => ({ ...t, narration: t.outcome ?? t.narration })),
    action,
  );
}
