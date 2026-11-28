import { frontier } from "./frontier";
import type { World } from "./types";

// Every world the app knows about. Stage 1 has one; add more here later.
export const worlds: World[] = [frontier];

// Look up a world by id (from the URL). Returns undefined if not found.
export function getWorld(id: string): World | undefined {
  return worlds.find((w) => w.id === id);
}
