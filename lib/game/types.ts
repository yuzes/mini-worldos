import type { Character, World, WorldState } from "@/lib/worlds/types";

// One line in the conversation.
export type Message = {
  id: string;
  role: "player" | "gm"; // union of string literals ~ a Kotlin enum
  text: string;
};

// What the browser is allowed to see. Character goals and secrets stay on
// the server: anything passed to a Client Component is visible in devtools.
export type PublicCharacter = Pick<Character, "id" | "name" | "role">;

export type PublicWorld = Pick<World, "id" | "title" | "premise" | "trivia" | "zh"> & {
  characters: PublicCharacter[];
  initialState: WorldState;
};

export function toPublicWorld(world: World): PublicWorld {
  return {
    id: world.id,
    title: world.title,
    premise: world.premise,
    trivia: world.trivia,
    zh: world.zh,
    characters: world.characters.map(({ id, name, role }) => ({ id, name, role })),
    initialState: world.initialState,
  };
}
