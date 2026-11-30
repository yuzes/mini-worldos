import { describe, expect, it } from "vitest";
import { applyStateChange, NO_CHANGE, WorldStateSchema, type StateChange, type WorldRules, type WorldState } from "./state";
import { formatDay, formatMeter, type MeterDef } from "@/lib/worlds/types";

// Meters like the frontier world's, plus a "gameOver" one like a Mars
// colony's oxygen, so every rule flag is covered.
const money: MeterDef = { id: "money", label: { en: "Money", zh: "钱" }, min: 0, max: 999_999, display: "money", spendable: true, guide: [] };
const stamina: MeterDef = {
  id: "stamina",
  label: { en: "Stamina", zh: "体力" },
  min: 0,
  max: 100,
  display: "bar",
  maxDrop: 20,
  maxRise: 0,
  refillOnSleep: true,
  atMin: "onlySleep",
  guide: [],
};
const oxygen: MeterDef = {
  id: "oxygen",
  label: { en: "Oxygen", zh: "氧气" },
  min: 0,
  max: 100,
  display: "bar",
  atMin: "gameOver",
  ending: { en: "You ran out of oxygen.", zh: "你的氧气耗尽了。" },
  guide: [],
};

const rules: WorldRules = { characterIds: ["rosa", "vance"], meters: [money, stamina] };
const base: WorldState = {
  day: 1,
  location: "Main street",
  meters: { money: 4000, stamina: 100 },
  inventory: { "Colt revolver": 1, cartridges: 12 },
  relationships: { rosa: 0, vance: 0 },
  events: ["Arrived in Dry Creek"],
  ended: null,
};
const change = (c: Partial<StateChange>): StateChange => ({ ...NO_CHANGE, ...c });
const pay = (cents: number, reason: string | null = "whiskey") => ({ money: { reason, delta: -cents } });

describe("applyStateChange", () => {
  it("buys a whiskey: money down, item up, location moves", () => {
    const r = applyStateChange(
      base,
      change({ location: "Silver Spur saloon", meterChanges: pay(15), itemsGained: [{ item: "whiskey", count: 1 }] }),
      rules,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return; // narrows the type: below, r.state exists
    expect(r.state.meters.money).toBe(3985);
    expect(r.state.inventory.whiskey).toBe(1);
    expect(r.state.location).toBe("Silver Spur saloon");
    expect(base.meters.money).toBe(4000); // the input was not mutated
  });

  it("rejects a charge that names no reason (the eval's 'charged for talking' bug)", () => {
    const r = applyStateChange(base, change({ meterChanges: pay(15, null) }), rules);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors[0]).toMatch(/reason is null/);
  });

  it("rejects spending money the player does not have, and changes nothing", () => {
    const r = applyStateChange(base, change({ meterChanges: pay(5000, "horse"), itemsGained: [{ item: "horse", count: 1 }] }), rules);
    expect(r.ok).toBe(false);
  });

  it("rejects unknown meters", () => {
    expect(applyStateChange(base, change({ meterChanges: { gold: { reason: null, delta: 5 } } }), rules).ok).toBe(false);
  });

  it("rejects using an item the player does not carry", () => {
    const r = applyStateChange(base, change({ itemsLost: [{ item: "dynamite", count: 1 }] }), rules);
    expect(r).toEqual({ ok: false, errors: ['Cannot lose 1 × "dynamite": player has 0'] });
  });

  it("is not fooled by prototype keys like 'constructor'", () => {
    const r = applyStateChange(base, change({ itemsLost: [{ item: "constructor", count: 1 }] }), rules);
    expect(r.ok).toBe(false);
  });

  it("removes an item when its count reaches zero", () => {
    const r = applyStateChange(base, change({ itemsLost: [{ item: "cartridges", count: 12 }] }), rules);
    expect(r.ok && "cartridges" in r.state.inventory).toBe(false);
  });

  it("can gain and use an item in the same turn", () => {
    const r = applyStateChange(
      base,
      change({ itemsGained: [{ item: "rope", count: 1 }], itemsLost: [{ item: "rope", count: 1 }] }),
      rules,
    );
    expect(r.ok && r.state.inventory.rope).toBe(undefined);
  });

  it("rejects unknown characters and clamps relationships to -10..10", () => {
    expect(applyStateChange(base, change({ relationshipChanges: [{ characterId: "ghost", delta: 1 }] }), rules).ok).toBe(false);
    const nearMax = { ...base, relationships: { rosa: 9, vance: 0 } };
    const r = applyStateChange(nearMax, change({ relationshipChanges: [{ characterId: "rosa", delta: 3 }] }), rules);
    expect(r.ok && r.state.relationships.rosa).toBe(10);
  });

  it("keeps only the latest 50 events", () => {
    const full = { ...base, events: Array.from({ length: 50 }, (_, i) => `event ${i}`) };
    const r = applyStateChange(full, change({ newEvents: ["newest"] }), rules);
    expect(r.ok && r.state.events.length).toBe(50);
    expect(r.ok && r.state.events.at(-1)).toBe("newest");
  });
});

describe("itemsUsed", () => {
  it("rejects an action that needs an item the player does not carry", () => {
    const r = applyStateChange(base, change({ itemsUsed: ["dynamite"] }), rules);
    expect(r).toEqual({ ok: false, errors: ['Action needs "dynamite", which the player does not carry'] });
  });

  it("allows using an item the player carries, without losing it", () => {
    const r = applyStateChange(base, change({ itemsUsed: ["Colt revolver"] }), rules);
    expect(r.ok && r.state.inventory["Colt revolver"]).toBe(1);
  });

  it("allows buying an item and using it in the same turn", () => {
    const r = applyStateChange(
      base,
      change({ meterChanges: pay(30, "rope"), itemsGained: [{ item: "rope", count: 1 }], itemsUsed: ["rope"] }),
      rules,
    );
    expect(r.ok).toBe(true);
  });
});

describe("stamina-like meters (maxDrop, maxRise 0, onlySleep, refillOnSleep)", () => {
  const spend = (n: number) => change({ meterChanges: { stamina: { reason: "work", delta: -n } } });

  it("spends stamina, and stops at 0 instead of going negative", () => {
    const r1 = applyStateChange(base, spend(20), rules);
    expect(r1.ok && r1.state.meters.stamina).toBe(80);
    const tired = { ...base, meters: { money: 4000, stamina: 5 } };
    const r2 = applyStateChange(tired, spend(20), rules);
    expect(r2.ok && r2.state.meters.stamina).toBe(0);
  });

  it("rejects a drop bigger than maxDrop, and any rise when maxRise is 0", () => {
    expect(applyStateChange(base, spend(30), rules).ok).toBe(false);
    expect(applyStateChange(base, change({ meterChanges: { stamina: { reason: "rest", delta: 5 } } }), rules).ok).toBe(false);
  });

  it("lets an exhausted player do nothing but sleep", () => {
    const exhausted = { ...base, meters: { money: 4000, stamina: 0 } };
    expect(applyStateChange(exhausted, change({ meterChanges: pay(15) }), rules).ok).toBe(false);
    expect(applyStateChange(exhausted, NO_CHANGE, rules).ok).toBe(true);
    // The model fills every meter: all at 0 is still "doing nothing".
    const filled = change({ meterChanges: { money: { reason: null, delta: 0 }, stamina: { reason: null, delta: 0 } } });
    expect(applyStateChange(exhausted, filled, rules).ok).toBe(true);
    const r = applyStateChange(exhausted, change({ slept: true }), rules);
    expect(r.ok && r.state.meters.stamina).toBe(100);
  });

  it("sleeping refills and moves to the next day, once", () => {
    const r = applyStateChange({ ...base, meters: { money: 4000, stamina: 30 } }, change({ slept: true, daysPassed: 1 }), rules);
    expect(r.ok && r.state.meters.stamina).toBe(100);
    expect(r.ok && r.state.day).toBe(2); // not 3
  });
});

describe("game over", () => {
  const marsRules: WorldRules = { characterIds: [], meters: [oxygen] };
  const mars: WorldState = { ...base, meters: { oxygen: 10 } };
  const breathe = (n: number) => change({ meterChanges: { oxygen: { reason: "a walk outside", delta: -n } } });

  it("ends the game when a gameOver meter reaches its minimum", () => {
    const r = applyStateChange(mars, breathe(15), marsRules);
    expect(r.ok && r.state.meters.oxygen).toBe(0);
    expect(r.ok && r.state.ended).toBe("You ran out of oxygen.");
  });

  it("refuses any further change once the game has ended", () => {
    const over = { ...mars, meters: { oxygen: 0 }, ended: "You ran out of oxygen." };
    expect(applyStateChange(over, NO_CHANGE, marsRules)).toEqual({ ok: false, errors: ["The game has ended"] });
  });
});

describe("old saves", () => {
  it("converts { moneyCents, stamina } into meters, with no ending", () => {
    const old = {
      day: 3,
      location: "Silver Spur",
      moneyCents: 3790,
      stamina: 94,
      inventory: {},
      relationships: {},
      events: [],
    };
    const s = WorldStateSchema.parse(old);
    expect(s.meters).toEqual({ money: 3790, stamina: 94 });
    expect(s.ended).toBe(null);
    expect("moneyCents" in s).toBe(false);
  });
});

describe("formatting", () => {
  it("formats money with the world's currency, and bars as value/max", () => {
    expect(formatMeter(money, 3990, { prefix: "$", suffix: "", perMajor: 100 })).toBe("$39.90");
    expect(formatMeter(money, 120, { prefix: "", suffix: " credits", perMajor: 1 })).toBe("120 credits");
    expect(formatMeter(stamina, 94, undefined)).toBe("94/100");
  });

  it("writes the day with the world's label", () => {
    expect(formatDay({ dayLabel: { en: "Sol {n}", zh: "第 {n} 个火星日" } }, 12, "en")).toBe("Sol 12");
    expect(formatDay({ dayLabel: { en: "Sol {n}", zh: "第 {n} 个火星日" } }, 12, "zh")).toBe("第 12 个火星日");
  });
});
