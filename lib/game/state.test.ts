import { describe, expect, it } from "vitest";
import { applyStateChange, formatMoney, NO_CHANGE, type StateChange, type WorldState } from "./state";

const ids = ["rosa", "vance"];
const base: WorldState = {
  day: 1,
  location: "Main street",
  moneyCents: 4000,
  inventory: { "Colt revolver": 1, cartridges: 12 },
  relationships: { rosa: 0, vance: 0 },
  events: ["Arrived in Dry Creek"],
};
const change = (c: Partial<StateChange>): StateChange => ({ ...NO_CHANGE, ...c });

describe("applyStateChange", () => {
  it("buys a whiskey: money down, item up, location moves", () => {
    const r = applyStateChange(
      base,
      change({ location: "Silver Spur saloon", moneyCentsDelta: -25, itemsGained: [{ item: "whiskey", count: 1 }] }),
      ids,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return; // narrows the type: below, r.state exists
    expect(r.state.moneyCents).toBe(3975);
    expect(r.state.inventory.whiskey).toBe(1);
    expect(r.state.location).toBe("Silver Spur saloon");
    expect(base.moneyCents).toBe(4000); // the input was not mutated
  });

  it("rejects spending money the player does not have, and changes nothing", () => {
    const r = applyStateChange(base, change({ moneyCentsDelta: -5000, itemsGained: [{ item: "horse", count: 1 }] }), ids);
    expect(r.ok).toBe(false);
  });

  it("rejects using an item the player does not carry", () => {
    const r = applyStateChange(base, change({ itemsLost: [{ item: "dynamite", count: 1 }] }), ids);
    expect(r).toEqual({ ok: false, errors: ['Cannot lose 1 × "dynamite": player has 0'] });
  });

  it("is not fooled by prototype keys like 'constructor'", () => {
    const r = applyStateChange(base, change({ itemsLost: [{ item: "constructor", count: 1 }] }), ids);
    expect(r.ok).toBe(false);
  });

  it("removes an item when its count reaches zero", () => {
    const r = applyStateChange(base, change({ itemsLost: [{ item: "cartridges", count: 12 }] }), ids);
    expect(r.ok && "cartridges" in r.state.inventory).toBe(false);
  });

  it("can gain and use an item in the same turn", () => {
    const r = applyStateChange(
      base,
      change({ itemsGained: [{ item: "rope", count: 1 }], itemsLost: [{ item: "rope", count: 1 }] }),
      ids,
    );
    expect(r.ok && r.state.inventory.rope).toBe(undefined);
  });

  it("rejects unknown characters and clamps relationships to -10..10", () => {
    expect(applyStateChange(base, change({ relationshipChanges: [{ characterId: "ghost", delta: 1 }] }), ids).ok).toBe(false);
    const nearMax = { ...base, relationships: { rosa: 9, vance: 0 } };
    const r = applyStateChange(nearMax, change({ relationshipChanges: [{ characterId: "rosa", delta: 3 }] }), ids);
    expect(r.ok && r.state.relationships.rosa).toBe(10);
  });

  it("keeps only the latest 50 events", () => {
    const full = { ...base, events: Array.from({ length: 50 }, (_, i) => `event ${i}`) };
    const r = applyStateChange(full, change({ newEvents: ["newest"] }), ids);
    expect(r.ok && r.state.events.length).toBe(50);
    expect(r.ok && r.state.events.at(-1)).toBe("newest");
  });
});

describe("formatMoney", () => {
  it("formats cents as dollars", () => {
    expect(formatMoney(3990)).toBe("$39.90");
    expect(formatMoney(5)).toBe("$0.05");
  });
});
