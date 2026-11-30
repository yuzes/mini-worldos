import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WorldStateSchema } from "@/lib/game/state";
import { worlds } from "./index";

// A world is one data file, so a typo there (a relationship for a character
// that does not exist, a meter missing from the start state) would only show
// up mid-game. These checks run on every world.
describe.each(worlds.map((w) => [w.id, w] as const))("world %s", (_id, world) => {
  const ids = world.characters.map((c) => c.id);

  it("has a valid start state", () => {
    expect(WorldStateSchema.safeParse(world.initialState).success).toBe(true);
  });

  it("has unique character ids", () => {
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("starts with a relationship for every character, and only for them", () => {
    expect(Object.keys(world.initialState.relationships).sort()).toEqual([...ids].sort());
  });

  it("only lists known characters as met", () => {
    for (const id of world.initialState.met) expect(ids).toContain(id);
  });

  it("starts every meter inside its range", () => {
    for (const m of world.meters) {
      const value = world.initialState.meters[m.id];
      expect(value, m.id).toBeGreaterThanOrEqual(m.min);
      expect(value, m.id).toBeLessThanOrEqual(m.max);
    }
  });

  it("has a currency if a meter shows money, and knockout details if a meter knocks out", () => {
    for (const m of world.meters) {
      if (m.display === "money") expect(world.currency, m.id).toBeDefined();
      if (m.atMin === "knockout") expect(m.knockout, m.id).toBeDefined();
    }
  });

  it("has its cover image in public/, if it names one", () => {
    if (world.cover) expect(existsSync(`public${world.cover.src}`), world.cover.src).toBe(true);
  });

  it("has Chinese text for the interface", () => {
    expect(world.zh).toBeDefined();
    for (const t of world.trivia) expect(t.zh, t.question).toBeDefined();
  });
});
