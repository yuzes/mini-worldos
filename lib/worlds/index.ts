import { frontier } from "./frontier";
import { kamurocho } from "./kamurocho";
import type { World } from "./types";

// Every world the app knows about.
export const worlds: World[] = [frontier, kamurocho];

// Look up a world by id (from the URL). Returns undefined if not found.
export function getWorld(id: string): World | undefined {
  return worlds.find((w) => w.id === id);
}
