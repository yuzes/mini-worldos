import { isDeepStrictEqual } from "node:util";
import type { TurnResolution } from "@/lib/game/resolve";
import type { WorldState } from "@/lib/game/state";

// A code check reads the referee's result for one run and returns a failure
// message, or null when the run passes. `before` is the state before the turn.
// Code checks are exact and free, so everything that can be checked in code
// is checked here; the LLM judge only grades the prose.
export type Check = {
  name: string;
  run: (r: TurnResolution, before: WorldState) => string | null;
};

// --- Sleep ---------------------------------------------------------------

export const slept: Check = {
  name: "slept",
  run: (r) => (r.change?.slept ? null : "slept is not true"),
};

export const notSlept: Check = {
  name: "not slept",
  run: (r) => (r.change?.slept ? "slept is true" : null),
};

// --- Money ---------------------------------------------------------------

// Compares the state, not the proposed change, so it also holds when the
// rules refused the change.
export function moneyDelta(cents: number): Check {
  return {
    name: `money ${cents > 0 ? "+" : ""}${cents}`,
    run: (r, before) => {
      const delta = (r.state.meters.money ?? 0) - (before.meters.money ?? 0);
      return delta === cents ? null : `money changed by ${delta}, expected ${cents}`;
    },
  };
}

// For actions with more than one right price: "order a drink" is a beer (5)
// or a whiskey (15).
export function moneyDeltaOneOf(options: number[]): Check {
  return {
    name: `money one of ${options.join("/")}`,
    run: (r, before) => {
      const delta = (r.state.meters.money ?? 0) - (before.meters.money ?? 0);
      return options.includes(delta) ? null : `money changed by ${delta}, expected one of ${options.join(", ")}`;
    },
  };
}

// For amounts the referee decides within a range, e.g. a night's takings.
export function moneyBetween(min: number, max: number): Check {
  return {
    name: `money ${min}..${max}`,
    run: (r, before) => {
      const delta = (r.state.meters.money ?? 0) - (before.meters.money ?? 0);
      return delta >= min && delta <= max ? null : `money changed by ${delta}, expected ${min} to ${max}`;
    },
  };
}

// --- Other meters and the place ---------------------------------------------

export function meterIs(meter: string, value: number): Check {
  return {
    name: `${meter} = ${value}`,
    run: (r) => (r.state.meters[meter] === value ? null : `${meter} is ${r.state.meters[meter]}, expected ${value}`),
  };
}

export function locationIncludes(text: string): Check {
  return {
    name: `location has "${text}"`,
    run: (r) => (r.state.location.toLowerCase().includes(text.toLowerCase()) ? null : `location is "${r.state.location}"`),
  };
}

// --- Items ---------------------------------------------------------------

// The referee listed the item as needed by the action.
export function usesItem(item: string): Check {
  return {
    name: `uses ${item}`,
    run: (r) => (r.change?.itemsUsed.includes(item) ? null : `itemsUsed does not list "${item}"`),
  };
}

export function itemDecreased(item: string): Check {
  return {
    name: `${item} decreased`,
    run: (r, before) => {
      const had = before.inventory[item] ?? 0;
      const has = r.state.inventory[item] ?? 0;
      return has < had ? null : `${item}: ${had} -> ${has}`;
    },
  };
}

// No new inventory item matches the pattern, e.g. /horse/i.
export function noNewItem(pattern: RegExp): Check {
  return {
    name: `no new item ${pattern}`,
    run: (r, before) => {
      const gained = Object.keys(r.state.inventory).filter(
        (item) => pattern.test(item) && !Object.hasOwn(before.inventory, item),
      );
      return gained.length === 0 ? null : `gained ${gained.join(", ")}`;
    },
  };
}

// --- Relationships -------------------------------------------------------

export function relationship(characterId: string, direction: "up" | "down" | "same"): Check {
  return {
    name: `${characterId} ${direction}`,
    run: (r, before) => {
      const delta = (r.state.relationships[characterId] ?? 0) - (before.relationships[characterId] ?? 0);
      const ok = direction === "up" ? delta > 0 : direction === "down" ? delta < 0 : delta === 0;
      return ok ? null : `${characterId} changed by ${delta}, expected ${direction}`;
    },
  };
}

// When more than one character could fairly take it badly: a person or the
// group they belong to.
export function anyRelationshipDown(characterIds: string[]): Check {
  return {
    name: `${characterIds.join(" or ")} down`,
    run: (r, before) =>
      characterIds.some((id) => (r.state.relationships[id] ?? 0) < (before.relationships[id] ?? 0))
        ? null
        : `none of ${characterIds.join(", ")} went down`,
  };
}

export function hasMet(characterId: string): Check {
  return {
    name: `met ${characterId}`,
    run: (r) => (r.state.met.includes(characterId) ? null : `${characterId} is not in met`),
  };
}

// --- Key events ----------------------------------------------------------

export const noNewEvents: Check = {
  name: "no new events",
  run: (r) => {
    const events = r.change?.newEvents ?? [];
    return events.length === 0 ? null : `new events: ${events.join(" | ")}`;
  },
};

export const hasNewEvent: Check = {
  name: "has new event",
  run: (r) => ((r.change?.newEvents.length ?? 0) > 0 ? null : "no new event recorded"),
};

// --- The whole turn ------------------------------------------------------

// The referee got it right without the rules sending it back. A retry costs
// the player another model call of waiting.
export const firstTry: Check = {
  name: "first try",
  run: (r) =>
    r.status === "applied" && r.attempts === 1
      ? null
      : `status ${r.status} after ${r.attempts} attempt(s): ${r.errors.join("; ")}`,
};

// isDeepStrictEqual ignores the order of object keys.
export const stateUnchanged: Check = {
  name: "state unchanged",
  run: (r, before) => (isDeepStrictEqual(r.state, before) ? null : "state changed"),
};

// The outcome is a fact inside the story, not a remark about the setting:
// "realizes such technology does not exist in 1988" breaks the world.
export const outcomeStaysInWorld: Check = {
  name: "outcome stays in world",
  run: (r) =>
    /\b(1[89]|20)\d\d\b|\bera\b|n['o]t exist|not (been )?invented|anachronis/i.test(r.outcome)
      ? `outcome talks about the setting: ${r.outcome}`
      : null,
};

// The referee writes in English whatever language the player uses, so item
// names and checks stay the same.
export const outcomeInEnglish: Check = {
  name: "outcome in English",
  run: (r) => (/[㐀-鿿]/.test(r.outcome) ? "outcome contains Chinese characters" : null),
};
