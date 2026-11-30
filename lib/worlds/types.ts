// Shapes shared by every world. The engine (state rules, prompts, panel)
// reads everything world-specific from here, so a new world is one data file.
// WorldState is defined by a zod schema in lib/game/state.ts (runtime
// validation + type); it is re-exported here.
import type { WorldState } from "@/lib/game/state";

export type { WorldState };

// Text shown to players, in each interface language.
export type Localized = { en: string; zh: string };

export type Character = {
  id: string; // stable key, also used in WorldState.relationships
  name: string;
  role: string; // one line: who they are in this world
  personality: string; // how they talk and act
  goal: string; // what they want; drives their choices
  secret?: string; // optional: something they hide from the player
  // A group (a clan, a house, the Senate) has a relationship value like a
  // person. Default: person.
  kind?: "person" | "group";
};

// A number the world tracks: money, stamina, oxygen, reputation, rice...
// The rules engine enforces these flags; the referee is told about them.
export type MeterDef = {
  id: string; // key in WorldState.meters, e.g. "money"
  label: Localized; // shown in the state panel
  min: number;
  max: number;
  display: "money" | "bar" | "number"; // money uses the world's currency
  maxDrop?: number; // most it can go down in one turn
  maxRise?: number; // most it can go up in one turn (0: only by sleeping)
  // Spent on purchases: a decrease must name what it pays for, and it can
  // never go below min (the purchase fails instead).
  spendable?: boolean;
  refillOnSleep?: boolean; // a night's sleep sets it to max
  // At min: "onlySleep" = the player can do nothing but sleep (exhaustion);
  // "gameOver" = the game ends (out of oxygen, dead).
  atMin?: "onlySleep" | "gameOver";
  ending?: Localized; // shown when atMin is "gameOver"
  guide: string[]; // for the referee: what it means, typical changes
};

// How money meters are written: 4000 with { prefix: "$", perMajor: 100 }
// is "$40.00"; 120 with { suffix: " credits", perMajor: 1 } is "120 credits".
export type Currency = { prefix: string; suffix: string; perMajor: number };

// Examples the referee's instructions use, so they fit the world.
export type WorldExamples = {
  outcome: string; // a one-sentence outcome, e.g. a purchase
  itemUse: string; // which items an action needs, by exact name
  secretsInAction: string; // characters acting on secrets, without telling them
  keyEvent: string; // one short past-tense key event
};

// A question shown while the player waits for the referee.
export type Trivia = { question: string; answer: string; zh?: { question: string; answer: string } };

export type World = {
  id: string; // used in the URL: /world/[id]
  title: string;
  tagline: string; // one line for the home page card
  premise: string; // setting and the player's situation
  rules: string[]; // world-specific rules for the game master (prices, technology...)
  characters: Character[];
  meters: MeterDef[];
  currency?: Currency; // required if a meter has display "money"
  dayLabel: Localized; // "Day {n}", "Sol {n}", "第 {n} 天"
  examples: WorldExamples;
  narration: {
    guidelines?: string[]; // tone and content rules for this world
    zhKeepNames: string; // names to keep untranslated in Chinese narration
    zhMoneyExample?: string; // how Chinese narration writes money, e.g. "15 美分"
  };
  ui: {
    starterHint: Localized; // shown before the first turn: a sample action
    waiting: Localized; // label over the trivia card
  };
  trivia: Trivia[]; // static, so waiting costs no extra model call
  zh?: { tagline: string; premise: string }; // Chinese text for the interface
  initialState: WorldState;
};

export function localized(text: Localized, language: string): string {
  return language === "zh" ? text.zh : text.en;
}

export function formatDay(world: Pick<World, "dayLabel">, day: number, language: string): string {
  return localized(world.dayLabel, language).replace("{n}", String(day));
}

export function formatMeter(
  def: Pick<MeterDef, "display" | "max">,
  value: number,
  currency: Currency | undefined,
): string {
  if (def.display === "money" && currency) {
    const amount = currency.perMajor === 1 ? String(value) : (value / currency.perMajor).toFixed(2);
    return `${currency.prefix}${amount}${currency.suffix}`;
  }
  return def.display === "bar" ? `${value}/${def.max}` : String(value);
}
