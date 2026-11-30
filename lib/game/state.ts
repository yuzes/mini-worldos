import { z } from "zod";
import { formatMeter, type Currency, type MeterDef } from "@/lib/worlds/types";

// ---------------------------------------------------------------------------
// World state: the single source of truth for "what is true right now".
// One zod schema gives both a runtime validator and (via z.infer) the
// TypeScript type, so the two can never drift apart. Nothing here is about
// one particular world: what the meters are, and how they behave, comes from
// the world's data (MeterDef).
// ---------------------------------------------------------------------------

export const LIMITS = {
  relationship: { min: -10, max: 10 },
  relationshipStep: 3, // most a relationship can move in one turn
  maxEvents: 50, // oldest key events drop off past this
  maxNewEventsPerTurn: 3,
  maxDaysPerTurn: 7,
  maxItemCount: 999,
} as const;

const StateObjectSchema = z.object({
  day: z.number().int().min(1),
  location: z.string().min(1).max(200),
  // meter id -> value, e.g. { money: 4000, stamina: 100 }. Integers only:
  // money is in the currency's smallest unit (cents), which avoids float
  // errors (0.1 + 0.2 !== 0.3) and makes "never below 0" an exact check.
  meters: z.record(z.string().min(1), z.number().int()),
  // item name -> count. Items at 0 are removed, so every count is >= 1.
  inventory: z.record(z.string().min(1), z.number().int().min(1).max(LIMITS.maxItemCount)),
  // character id -> how they feel about the player, -10..10
  relationships: z.record(
    z.string(),
    z.number().int().min(LIMITS.relationship.min).max(LIMITS.relationship.max),
  ),
  events: z.array(z.string().min(1).max(300)).max(LIMITS.maxEvents),
  // Ids of the characters the player has met. The state panel shows only
  // these, so a new game does not list the whole cast (and its spoilers).
  met: z.array(z.string()).max(100),
  // Set when the game is over (a "gameOver" meter hit its minimum): why.
  ended: z.string().min(1).max(300).nullable(),
});

// Older saves: before meters they had { moneyCents, stamina }; before `met`
// the panel showed everyone in `relationships`. Reading converts them, so old
// games keep working and look the same; the next save writes the new shape.
function upgradeOldState(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  const { moneyCents, stamina, ...rest } = value as Record<string, unknown>;
  const known = typeof rest.relationships === "object" && rest.relationships ? Object.keys(rest.relationships) : [];
  const upgraded: Record<string, unknown> = { ended: null, met: known, ...rest };
  if (!("meters" in rest) && typeof moneyCents === "number" && typeof stamina === "number") {
    upgraded.meters = { money: moneyCents, stamina };
  }
  return upgraded;
}

export const WorldStateSchema = z.preprocess(upgradeOldState, StateObjectSchema);

export type WorldState = z.infer<typeof StateObjectSchema>;

// ---------------------------------------------------------------------------
// State change: what the model proposes after each turn. It describes a
// *difference*, not a whole new state, so the model cannot quietly rewrite
// things it did not mean to touch (e.g. reset the inventory).
//
// Shape choices for structured output:
// - Arrays of {item, count} instead of {[item]: count}: some providers'
//   strict JSON-schema modes do not allow objects with arbitrary keys.
// - `nullable` instead of `optional`: strict modes want every field present.
// - .describe() texts are sent to the model as part of the JSON schema.
// ---------------------------------------------------------------------------

const ItemCountSchema = z.object({
  item: z.string().min(1).max(100).describe("Exact item name"),
  count: z.number().int().min(1).max(LIMITS.maxItemCount),
});

// One meter's change this turn. `reason` comes before `delta` on purpose:
// the model names what a change is for before it writes the amount.
const MeterChangeSchema = z.object({
  reason: z.string().min(1).max(100).nullable(),
  delta: z.number().int(),
});

// meterChanges is keyed by meter id: { money: {...}, stamina: {...} }. The
// model gets one fixed field per meter of its world (stateChangeSchemaFor
// below), each defaulting to "no change". Found by the eval: given a list
// to fill instead, it listed every meter, with a made-up reason for each.
export const StateChangeSchema = z.object({
  location: z
    .string()
    .min(1)
    .max(200)
    .nullable()
    .describe("The player's new location if they moved this turn, otherwise null"),
  meterChanges: z.record(z.string(), MeterChangeSchema),
  itemsGained: z.array(ItemCountSchema).max(10).describe("Items the player received this turn"),
  itemsLost: z.array(ItemCountSchema).max(10).describe("Items the player used up, gave away, sold or lost"),
  relationshipChanges: z
    .array(
      z.object({
        characterId: z.string().describe("Character id, e.g. 'rosa'"),
        delta: z.number().int().min(-LIMITS.relationshipStep).max(LIMITS.relationshipStep),
      }),
    )
    .max(5)
    .describe("Only characters whose attitude toward the player changed this turn"),
  newEvents: z
    .array(z.string().min(1).max(200))
    .max(LIMITS.maxNewEventsPerTurn)
    .describe("Key facts the story must remember later; usually empty"),
  metCharacters: z
    .array(z.string())
    .max(5)
    .describe("Ids of characters the player meets or learns the name of this turn; usually empty"),
  daysPassed: z.number().int().min(0).max(LIMITS.maxDaysPerTurn).describe("Usually 0"),
  slept: z
    .boolean()
    .describe(
      "True only if the latest message says the player goes to sleep for the night. Renting a room or going to it is not sleeping.",
    ),
  itemsUsed: z
    .array(z.string().min(1).max(100))
    .max(5)
    .describe(
      "Exact names of every inventory item the action needs, whether or not it is used up. " +
        "Empty if the action needs no item.",
    ),
});

export type StateChange = z.infer<typeof StateChangeSchema>;

// The schema the referee fills in for one world: meterChanges has exactly one
// field per meter, with descriptions written from the meter's flags.
export function stateChangeSchemaFor(meters: readonly MeterDef[]) {
  const fields = Object.fromEntries(
    meters.map((m) => [
      m.id,
      z
        .object({
          reason: z
            .string()
            .min(1)
            .max(100)
            .nullable()
            .describe(
              m.spendable
                ? "What the latest message pays for; null if it pays for nothing. Earlier purchases are already paid."
                : `What changes ${m.label.en.toLowerCase()} this turn; null if nothing`,
            ),
          delta: z
            .number()
            .int()
            .describe(
              m.spendable
                ? "Change this turn: -15 after paying 15. 0 unless the latest message pays for something."
                : "Change this turn; 0 if none",
            ),
        })
        .describe(m.label.en),
    ]),
  );
  return StateChangeSchema.extend({
    meterChanges: z
      .object(fields)
      .describe("One entry per meter: delta 0 and reason null when it does not change. Sleep refills are automatic."),
  });
}

export const NO_CHANGE: StateChange = {
  location: null,
  meterChanges: {},
  itemsGained: [],
  itemsLost: [],
  relationshipChanges: [],
  newEvents: [],
  metCharacters: [],
  daysPassed: 0,
  slept: false,
  itemsUsed: [],
};

// What the rules need to know about the world.
export type WorldRules = {
  characterIds: readonly string[];
  meters: readonly MeterDef[];
  currency?: Currency; // for notes like "lost ¥12,000"
};

export function rulesFor(world: { characters: { id: string }[]; meters: MeterDef[]; currency?: Currency }): WorldRules {
  return { characterIds: world.characters.map((c) => c.id), meters: world.meters, currency: world.currency };
}

// ---------------------------------------------------------------------------
// Applying a change: all or nothing, like a database transaction. Buying a
// whiskey is "-15 cents" and "+1 whiskey" together; applying only the half
// that passes would hand out free whiskey.
// ---------------------------------------------------------------------------

// A discriminated union: check `ok` and TypeScript knows which fields exist.
// Same idea as a Kotlin sealed class Result { Success(state), Failure(errors) }.
// `notes` are what the rules did on their own (daily costs, a knockout), in
// plain English, so the narrator can tell them.
export type ApplyResult = { ok: true; state: WorldState; notes: string[] } | { ok: false; errors: string[] };

export function applyStateChange(state: WorldState, change: StateChange, rules: WorldRules): ApplyResult {
  const errors: string[] = [];
  if (state.ended) return { ok: false, errors: ["The game has ended"] };

  // Exhaustion: while an "onlySleep" meter is at its minimum, the player can
  // only sleep (or do nothing at all).
  for (const def of rules.meters) {
    if (def.atMin === "onlySleep" && (state.meters[def.id] ?? def.min) <= def.min && !change.slept && !isNoChange(change)) {
      errors.push(`The player is exhausted (${def.id} ${def.min}) and can only sleep`);
    }
  }

  // Meters
  const meters: Record<string, number> = { ...state.meters };
  for (const [meter, { reason, delta }] of Object.entries(change.meterChanges)) {
    const def = rules.meters.find((m) => m.id === meter);
    if (!def) {
      errors.push(`Unknown meter "${meter}"`);
      continue;
    }
    if (delta === 0) continue;
    if (def.maxDrop !== undefined && delta < -def.maxDrop) {
      errors.push(`${meter} can drop at most ${def.maxDrop} in one turn, not ${-delta}`);
    }
    if (def.maxRise !== undefined && delta > def.maxRise) {
      errors.push(
        def.maxRise === 0 ? `${meter} cannot rise this way (only by sleeping)` : `${meter} can rise at most ${def.maxRise} in one turn`,
      );
    }
    const before = meters[meter] ?? def.min;
    if (def.spendable && delta < 0) {
      // Found by the eval: the outcome said the player only talked, yet the
      // number still charged a drink. A charge must name what it is for.
      if (reason === null) {
        errors.push(`${meter} changes by ${delta} but reason is null: name what the player pays for, or set delta to 0`);
      }
      if (before + delta < def.min) {
        errors.push(`Cannot spend ${-delta} ${meter} with only ${before}`);
      }
    }
    // Everything else stops at its limits: a turn that costs more stamina
    // than is left still happens and leaves the player at 0.
    meters[meter] = Math.max(def.min, Math.min(def.max, before + delta));
  }

  // Items: gains first, so "buy a rope and use it" in one turn works.
  const inventory: Record<string, number> = { ...state.inventory };
  for (const { item, count } of change.itemsGained) {
    inventory[item] = Math.min((inventory[item] ?? 0) + count, LIMITS.maxItemCount);
  }
  // Every item the action needs must be carried. This closes the hole where
  // the model lets the player use something without listing it as lost.
  for (const item of change.itemsUsed) {
    if (!Object.hasOwn(inventory, item)) {
      errors.push(`Action needs "${item}", which the player does not carry`);
    }
  }
  for (const { item, count } of change.itemsLost) {
    const have = Object.hasOwn(inventory, item) ? inventory[item] : 0;
    if (have < count) {
      errors.push(`Cannot lose ${count} × "${item}": player has ${have}`);
    } else if (have === count) {
      delete inventory[item];
    } else {
      inventory[item] = have - count;
    }
  }

  // People: unknown ids are errors. Anyone met, or whose attitude changes,
  // is known from now on. Relationships saturate at -10..10.
  const met = new Set(state.met);
  for (const id of change.metCharacters) {
    if (rules.characterIds.includes(id)) met.add(id);
    else errors.push(`Unknown character id "${id}"`);
  }
  const relationships: Record<string, number> = { ...state.relationships };
  for (const { characterId, delta } of change.relationshipChanges) {
    if (!rules.characterIds.includes(characterId)) {
      errors.push(`Unknown character id "${characterId}"`);
      continue;
    }
    met.add(characterId);
    const next = (relationships[characterId] ?? 0) + delta;
    relationships[characterId] = Math.max(LIMITS.relationship.min, Math.min(LIMITS.relationship.max, next));
  }

  if (errors.length > 0) return { ok: false, errors };

  // From here on the rules act on their own: the change was valid.
  const notes: string[] = [];
  const events = [...state.events, ...change.newEvents];
  let location = change.location ?? state.location;
  const show = (def: MeterDef, value: number) =>
    def.display === "money" && rules.currency ? formatMeter(def, value, rules.currency) : `${value} ${def.label.en.toLowerCase()}`;

  // A night's sleep refills what sleep refills.
  if (change.slept) {
    for (const def of rules.meters) if (def.refillOnSleep) meters[def.id] = def.max;
  }

  // Every day that passes, meters with a daily change move by it. A night's
  // sleep moves to the next day. Max, not sum: a model that sets both slept
  // and daysPassed=1 must not skip two days.
  const days = Math.max(change.daysPassed, change.slept ? 1 : 0);
  for (const def of rules.meters) {
    if (!def.perDay || days === 0) continue;
    const before = meters[def.id] ?? def.min;
    const wanted = before + def.perDay * days;
    meters[def.id] = Math.max(def.min, Math.min(def.max, wanted));
    const word = def.perDay < 0 ? "fell" : "rose";
    // The new total too: the narrator otherwise does the arithmetic, wrongly.
    notes.push(
      `Overnight, ${def.label.en.toLowerCase()} ${word} by ${show(def, Math.abs(meters[def.id] - before))} to ${show(def, meters[def.id])}.`,
    );
    if (wanted < def.min) {
      const short = `Could not cover the daily ${def.label.en.toLowerCase()} costs: short by ${show(def, def.min - wanted)}`;
      notes.push(`${short}.`);
      events.push(short);
    }
  }

  // A lost fight: a "knockout" meter at its minimum. The player wakes up
  // somewhere else with part of their money gone; the game goes on.
  for (const def of rules.meters) {
    if (def.atMin !== "knockout" || !def.knockout || (meters[def.id] ?? def.min) > def.min) continue;
    const lost: string[] = [];
    for (const spend of rules.meters.filter((m) => m.spendable)) {
      const amount = Math.floor(((meters[spend.id] ?? spend.min) - spend.min) * def.knockout.loseShare);
      meters[spend.id] = (meters[spend.id] ?? spend.min) - amount;
      // What is left, too: "lighter" alone read as "pockets empty".
      if (amount > 0) lost.push(`${show(spend, amount)} of ${spend.label.en.toLowerCase()} (${show(spend, meters[spend.id])} left)`);
    }
    meters[def.id] = def.knockout.restoreTo;
    location = def.knockout.wakeAt;
    const what = `Knocked out; woke up at ${def.knockout.wakeAt}${lost.length ? ` and lost ${lost.join(", ")}` : ""}`;
    notes.push(`The player is knocked out and wakes up at ${def.knockout.wakeAt}${lost.length ? `, having lost ${lost.join(", ")}` : ""}.`);
    events.push(what);
  }

  // The end: a "gameOver" meter at its minimum.
  const fatal = rules.meters.find((def) => def.atMin === "gameOver" && meters[def.id] <= def.min);

  const next: WorldState = {
    day: state.day + days,
    location,
    meters,
    inventory,
    relationships,
    events: events.slice(-LIMITS.maxEvents),
    met: [...met],
    ended: fatal ? (fatal.ending?.en ?? `${fatal.id} reached ${fatal.min}`) : null,
  };

  // Final safety net: whatever happened above, never hand back a state that
  // breaks the schema.
  const checked = StateObjectSchema.safeParse(next);
  if (!checked.success) {
    return { ok: false, errors: checked.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
  }
  return { ok: true, state: checked.data, notes };
}

// True when a change does nothing at all (what an exhausted player may do).
// Meters count as unchanged at delta 0: the model always fills every meter.
function isNoChange(change: StateChange): boolean {
  return (
    change.location === null &&
    Object.values(change.meterChanges).every((m) => m.delta === 0) &&
    change.itemsGained.length === 0 &&
    change.itemsLost.length === 0 &&
    change.relationshipChanges.length === 0 &&
    change.newEvents.length === 0 &&
    change.metCharacters.length === 0 &&
    change.daysPassed === 0 &&
    !change.slept &&
    change.itemsUsed.length === 0
  );
}
