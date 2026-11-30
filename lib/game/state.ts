import { z } from "zod";

// ---------------------------------------------------------------------------
// World state: the single source of truth for "what is true right now".
// One zod schema gives both a runtime validator and (via z.infer) the
// TypeScript type, so the two can never drift apart.
// ---------------------------------------------------------------------------

export const LIMITS = {
  relationship: { min: -10, max: 10 },
  relationshipStep: 3, // most a relationship can move in one turn
  maxEvents: 50, // oldest key events drop off past this
  maxNewEventsPerTurn: 3,
  maxDaysPerTurn: 7,
  maxItemCount: 999,
  maxStamina: 100,
  maxStaminaCostPerTurn: 20
} as const;

export const WorldStateSchema = z.object({
  day: z.number().int().min(1),
  location: z.string().min(1).max(200),
  // Money in integer cents: $39.90 is 3990. Integers avoid float errors
  // (0.1 + 0.2 !== 0.3) and make "can never go below 0" an exact check.
  moneyCents: z.number().int().min(0),
  // item name -> count. Items at 0 are removed, so every count is >= 1.
  inventory: z.record(z.string().min(1), z.number().int().min(1).max(LIMITS.maxItemCount)),
  // character id -> how they feel about the player, -10..10
  relationships: z.record(
    z.string(),
    z.number().int().min(LIMITS.relationship.min).max(LIMITS.relationship.max),
  ),
  events: z.array(z.string().min(1).max(300)).max(LIMITS.maxEvents),
  stamina: z.number().int().min(0).max(LIMITS.maxStamina)
});

export type WorldState = z.infer<typeof WorldStateSchema>;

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

export const StateChangeSchema = z.object({
  location: z
    .string()
    .min(1)
    .max(200)
    .nullable()
    .describe("The player's new location if they moved this turn, otherwise null"),
  // Before moneyCentsDelta on purpose: the model names what it charges for
  // before it writes the amount. See the payment rule in applyStateChange.
  payment: z
    .string()
    .min(1)
    .max(100)
    .nullable()
    .describe(
      "What the player pays for or loses money to in the latest message (e.g. 'whiskey', 'a fine'), " +
        "or null if they pay nothing this turn",
    ),
  moneyCentsDelta: z
    .number()
    .int()
    .describe(
      "Change in the player's money in cents: -25 after paying 25 cents this turn. 0 unless the latest message " +
        "pays for something; earlier purchases are already paid.",
    ),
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
  daysPassed: z.number().int().min(0).max(LIMITS.maxDaysPerTurn).describe("Usually 0"),
  staminaDelta: z
    .number()
    .int()
    .min(-LIMITS.maxStaminaCostPerTurn)
    .max(0)
    .describe("Stamina spent this turn: 0 or negative, e.g. -1 for talking, -20 for a fight. Never positive; report sleep with `slept`."),
  slept: z
    .boolean()
    .describe(
      "True only if the latest message says the player goes to sleep for the night. Renting a room or going to it is not sleeping.",
    ),
  itemsUsed: z
    .array(z.string().min(1).max(100))
    .max(5)
    .describe(
      "Exact names of every inventory item the action needs, whether or not it is used up: " +
        "shooting needs 'Colt revolver' and 'cartridges'. Empty if the action needs no item.",
    ),
});

export type StateChange = z.infer<typeof StateChangeSchema>;

export const NO_CHANGE: StateChange = {
  location: null,
  payment: null,
  moneyCentsDelta: 0,
  itemsGained: [],
  itemsLost: [],
  relationshipChanges: [],
  newEvents: [],
  daysPassed: 0,
  staminaDelta: 0,
  slept: false,
  itemsUsed: [],
};

// ---------------------------------------------------------------------------
// Applying a change: all or nothing, like a database transaction. Buying a
// whiskey is "-25 cents" and "+1 whiskey" together; applying only the half
// that passes would hand out free whiskey.
// ---------------------------------------------------------------------------

// A discriminated union: check `ok` and TypeScript knows which fields exist.
// Same idea as a Kotlin sealed class Result { Success(state), Failure(errors) }.
export type ApplyResult = { ok: true; state: WorldState } | { ok: false; errors: string[] };

export function applyStateChange(
  state: WorldState,
  change: StateChange,
  characterIds: readonly string[],
): ApplyResult {
  const errors: string[] = [];

  // Money
  const moneyCents = state.moneyCents + change.moneyCentsDelta;
  if (moneyCents < 0) {
    errors.push(`Cannot spend ${-change.moneyCentsDelta} cents with only ${state.moneyCents}`);
  }
  // Found by the eval: the outcome said the player only talked, yet the
  // number still charged a drink. A charge must name what it is for.
  if (change.moneyCentsDelta < 0 && change.payment === null) {
    errors.push(
      `moneyCentsDelta is ${change.moneyCentsDelta} but payment is null: ` +
        "name what the player pays for this turn, or set moneyCentsDelta to 0",
    );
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

  // Relationships: unknown ids are errors; totals saturate at -10..10.
  const relationships: Record<string, number> = { ...state.relationships };
  for (const { characterId, delta } of change.relationshipChanges) {
    if (!characterIds.includes(characterId)) {
      errors.push(`Unknown character id "${characterId}"`);
      continue;
    }
    const next = (relationships[characterId] ?? 0) + delta;
    relationships[characterId] = Math.max(LIMITS.relationship.min, Math.min(LIMITS.relationship.max, next));
  }

  // Stamina: at 0 the player can only sleep. A turn that costs more than is
  // left still happens and leaves the player at 0 (they push through).
  if (state.stamina === 0 && !change.slept && !isNoChange(change)) {
    errors.push("The player is exhausted (stamina 0) and can only sleep");
  }
  const stamina = change.slept
    ? LIMITS.maxStamina
    : Math.max(0, state.stamina + change.staminaDelta);

  if (errors.length > 0) return { ok: false, errors };

  const next: WorldState = {
    // A night's sleep moves to the next day. Max, not sum: a model that sets
    // both slept and daysPassed=1 must not skip two days.
    day: state.day + Math.max(change.daysPassed, change.slept ? 1 : 0),
    location: change.location ?? state.location,
    moneyCents,
    inventory,
    relationships,
    events: [...state.events, ...change.newEvents].slice(-LIMITS.maxEvents),
    stamina,
  };

  // Final safety net: whatever happened above, never hand back a state that
  // breaks the schema.
  const checked = WorldStateSchema.safeParse(next);
  if (!checked.success) {
    return { ok: false, errors: checked.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
  }
  return { ok: true, state: checked.data };
}

// True when a change does nothing at all (what an exhausted player may do).
function isNoChange(change: StateChange): boolean {
  return JSON.stringify(change) === JSON.stringify(NO_CHANGE);
}

export function formatMoney(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
