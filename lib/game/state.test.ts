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
  stamina: 100
};
const change = (c: Partial<StateChange>): StateChange => ({ ...NO_CHANGE, ...c });

describe("applyStateChange", () => {
  it("buys a whiskey: money down, item up, location moves", () => {
    const r = applyStateChange(
      base,
      change({
        location: "Silver Spur saloon",
        payment: "whiskey",
        moneyCentsDelta: -25,
        itemsGained: [{ item: "whiskey", count: 1 }],
      }),
      ids,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return; // narrows the type: below, r.state exists
    expect(r.state.moneyCents).toBe(3975);
    expect(r.state.inventory.whiskey).toBe(1);
    expect(r.state.location).toBe("Silver Spur saloon");
    expect(base.moneyCents).toBe(4000); // the input was not mutated
  });

  it("rejects a charge that names no payment (the eval's 'charged for talking' bug)", () => {
    const r = applyStateChange(base, change({ moneyCentsDelta: -15 }), ids);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors[0]).toMatch(/payment is null/);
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

describe("itemsUsed", () => {
  it("rejects an action that needs an item the player does not carry", () => {
    const r = applyStateChange(base, change({ itemsUsed: ["dynamite"] }), ids);
    expect(r).toEqual({ ok: false, errors: ['Action needs "dynamite", which the player does not carry'] });
  });

  it("allows using an item the player carries, without losing it", () => {
    const r = applyStateChange(base, change({ itemsUsed: ["Colt revolver"] }), ids);
    expect(r.ok && r.state.inventory["Colt revolver"]).toBe(1);
  });

  it("allows buying an item and using it in the same turn", () => {
    const r = applyStateChange(
      base,
      change({ payment: "rope", moneyCentsDelta: -30, itemsGained: [{ item: "rope", count: 1 }], itemsUsed: ["rope"] }),
      ids,
    );
    expect(r.ok).toBe(true);
  });
});

describe("stamina", () => {
  it("spends stamina, and stops at 0 instead of going negative", () => {
    const r1 = applyStateChange(base, change({ staminaDelta: -20 }), ids);
    expect(r1.ok && r1.state.stamina).toBe(80);
    const tired = { ...base, stamina: 5 };
    const r2 = applyStateChange(tired, change({ staminaDelta: -20 }), ids);
    expect(r2.ok && r2.state.stamina).toBe(0);
  });

  it("lets an exhausted player do nothing but sleep", () => {
    const exhausted = { ...base, stamina: 0 };
    expect(applyStateChange(exhausted, change({ moneyCentsDelta: -15 }), ids).ok).toBe(false);
    expect(applyStateChange(exhausted, NO_CHANGE, ids).ok).toBe(true);
    const r = applyStateChange(exhausted, change({ slept: true }), ids);
    expect(r.ok && r.state.stamina).toBe(100);
  });

  it("sleeping restores full stamina and moves to the next day, once", () => {
    const r = applyStateChange({ ...base, stamina: 30 }, change({ slept: true, daysPassed: 1 }), ids);
    expect(r.ok && r.state.stamina).toBe(100);
    expect(r.ok && r.state.day).toBe(2); // not 3
  });
});

describe("formatMoney", () => {
  it("formats cents as dollars", () => {
    expect(formatMoney(3990)).toBe("$39.90");
    expect(formatMoney(5)).toBe("$0.05");
  });
});
