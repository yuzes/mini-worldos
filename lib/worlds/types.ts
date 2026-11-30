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
  zh?: { name: string; role?: string }; // how Chinese players know them
};

// Who the player is: what they own and why the story turns around them.
export type PlayerDef = {
  background: string;
  name?: string; // what people call the player; none = only "you"
  zh?: { background: string; name?: string };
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
  // Changes by itself every day that passes: rent and wages (-250000), a
  // salary (+), hunger. Applied by the rules, never by the model.
  perDay?: number;
  // At min: "onlySleep" = the player can do nothing but sleep (exhaustion);
  // "knockout" = the player wakes up somewhere else, poorer (a lost fight);
  // "gameOver" = the game ends (out of oxygen, dead).
  atMin?: "onlySleep" | "knockout" | "gameOver";
  knockout?: {
    wakeAt: string; // the location they wake up in
    restoreTo: number; // this meter's value on waking
    loseShare: number; // share of every spendable meter lost, 0.5 = half
  };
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
  // Home page card image, 16:9, in public/worlds/. Generated, so it shows
  // the setting and an original scene, never the source's characters.
  cover?: { src: string; alt: string };
  premise: string; // setting and the player's situation
  rules: string[]; // world-specific rules for the game master (prices, technology...)
  player: PlayerDef;
  characters: Character[];
  meters: MeterDef[];
  currency?: Currency; // required if a meter has display "money"
  dayLabel: Localized; // "Day {n}", "Sol {n}", "第 {n} 天"
  examples: WorldExamples;
  narration: {
    guidelines?: string[]; // tone and content rules for this world
    // Chinese narration: names with an official Chinese form (characters'
    // zh names are added to this automatically)...
    zhNames?: Record<string, string>; // e.g. { Kamurocho: "神室町" }
    // ...and names to keep as they are, e.g. "Rosa, Dry Creek, Silver Spur"
    zhKeepNames?: string;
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

export function characterName(c: Pick<Character, "name" | "zh">, language: string): string {
  return language === "zh" && c.zh ? c.zh.name : c.name;
}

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
    // Whole units get thousands separators (¥1,250,000); cents stay as $39.90.
    const amount = currency.perMajor === 1 ? value.toLocaleString("en-US") : (value / currency.perMajor).toFixed(2);
    return `${currency.prefix}${amount}${currency.suffix}`;
  }
  return def.display === "bar" ? `${value}/${def.max}` : String(value);
}
