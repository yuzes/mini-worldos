// Shapes shared by every world. Plain TypeScript types for now;
// in stage 2 WorldState moves to a zod schema so the server can
// validate what the model returns at runtime.

export type Character = {
  id: string; // stable key, also used in WorldState.relationships
  name: string;
  role: string; // one line: who they are in town
  personality: string; // how they talk and act
  goal: string; // what they want; drives their choices
  secret?: string; // optional: something they hide from the player
};

export type WorldState = {
  day: number;
  location: string;
  gold: number; // dollars; can never go below 0
  inventory: Record<string, number>; // item name -> count
  relationships: Record<string, number>; // character id -> -10..10
  events: string[]; // key facts the story must not forget
};

export type World = {
  id: string; // used in the URL: /world/[id]
  title: string;
  tagline: string; // one line for the home page card
  premise: string; // setting and the player's situation
  rules: string[]; // world-specific rules for the game master
  characters: Character[];
  initialState: WorldState;
};
