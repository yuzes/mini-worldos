// Shapes shared by every world. WorldState is defined by a zod schema in
// lib/game/state.ts (runtime validation + type); it is re-exported here.
import type { WorldState } from "@/lib/game/state";

export type { WorldState };

export type Character = {
  id: string; // stable key, also used in WorldState.relationships
  name: string;
  role: string; // one line: who they are in town
  personality: string; // how they talk and act
  goal: string; // what they want; drives their choices
  secret?: string; // optional: something they hide from the player
};

// A question shown while the player waits for the referee (step 2.8).
export type Trivia = { question: string; answer: string; zh?: { question: string; answer: string } };

export type World = {
  id: string; // used in the URL: /world/[id]
  title: string;
  tagline: string; // one line for the home page card
  premise: string; // setting and the player's situation
  rules: string[]; // world-specific rules for the game master
  characters: Character[];
  trivia: Trivia[]; // static, so waiting costs no extra model call
  zh?: { tagline: string; premise: string }; // Chinese text for the interface
  initialState: WorldState;
};
