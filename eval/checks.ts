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

// The referee writes in English whatever language the player uses, so item
// names and checks stay the same.
export const outcomeInEnglish: Check = {
  name: "outcome in English",
  run: (r) => (/[㐀-鿿]/.test(r.outcome) ? "outcome contains Chinese characters" : null),
};
