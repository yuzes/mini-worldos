import type { ModelMessage } from "ai";
import type { Message } from "./types";

// The text of one stored turn: what the player did and what the story said.
export type TurnText = { turnNumber: number; playerText: string; narration: string };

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
