import type { Character, MeterDef, World, WorldState } from "@/lib/worlds/types";

// One line in the conversation.
export type Message = {
  id: string;
  role: "player" | "gm"; // union of string literals ~ a Kotlin enum
  text: string;
};

// What the browser is allowed to see. Character goals and secrets stay on
// the server: anything passed to a Client Component is visible in devtools.
// The referee's guide lines for meters stay there too.
export type PublicCharacter = Pick<Character, "id" | "name" | "role" | "kind" | "zh">;
export type PublicMeter = Pick<MeterDef, "id" | "label" | "min" | "max" | "display" | "ending">;

export type PublicWorld = Pick<World, "id" | "title" | "premise" | "trivia" | "zh" | "currency" | "dayLabel" | "ui"> & {
  characters: PublicCharacter[];
  meters: PublicMeter[];
  initialState: WorldState;
};

export function toPublicWorld(world: World): PublicWorld {
  return {
    id: world.id,
    title: world.title,
    premise: world.premise,
    trivia: world.trivia,
    zh: world.zh,
    currency: world.currency,
    dayLabel: world.dayLabel,
    ui: world.ui,
    characters: world.characters.map(({ id, name, role, kind, zh }) => ({ id, name, role, kind, zh })),
    meters: world.meters.map(({ id, label, min, max, display, ending }) => ({ id, label, min, max, display, ending })),
    initialState: world.initialState,
  };
}
